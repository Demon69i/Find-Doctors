/**
 * Bangladesh SMS Notification & OTP Architecture Module
 *
 * Supports Bangladesh SMS Gateways:
 * 1. SSL Wireless (SMS Plus Gateway v3) - https://smsplus.sslwireless.com
 * 2. BulkSMS BD / Greenweb BD / Generic Bangladesh HTTP REST SMS Gateway
 *
 * Environment variables:
 * - BANGLADESH_SMS_GATEWAY_API_KEY: API token/key issued by the SMS provider.
 * - BANGLADESH_SMS_SENDER_ID: BTRC-approved Masking / Sender ID (e.g. "FINDDOCTOR").
 * - BANGLADESH_SMS_GATEWAY_URL: (Optional) Custom gateway endpoint URL.
 * - SMS_MOCK_MODE: (Optional, non-production only) "true" logs safe metadata in local dev
 *   without calling an external provider and NEVER exposes OTPs or credentials to clients.
 */

export type SmsNotificationEvent =
  | 'appointment_requested'
  | 'appointment_confirmed'
  | 'appointment_rescheduled'
  | 'appointment_cancelled'
  | 'appointment_reminder'
  | 'password_reset_otp';

export interface SmsSendResult {
  sent: boolean;
  configured: boolean;
  mode: 'live' | 'mock_dev' | 'disabled';
  provider: string;
  recipient: string;
  event?: SmsNotificationEvent;
  messageId?: string;
  error?: string;
  statusMessage: string;
}

class SmsService {
  private apiKey: string;
  private senderId: string;
  private gatewayUrl: string;
  public readonly isConfigured: boolean;
  public readonly isMockDevMode: boolean;
  public readonly providerName: string;

  constructor() {
    this.apiKey = process.env.BANGLADESH_SMS_GATEWAY_API_KEY?.trim() || '';
    this.senderId = process.env.BANGLADESH_SMS_SENDER_ID?.trim() || '';
    this.gatewayUrl =
      process.env.BANGLADESH_SMS_GATEWAY_URL?.trim() ||
      'https://smsplus.sslwireless.com/api/v3/send-sms';

    this.isConfigured = Boolean(this.apiKey && this.senderId);
    const isProd = process.env.NODE_ENV === 'production';
    this.isMockDevMode = !this.isConfigured && !isProd && process.env.SMS_MOCK_MODE === 'true';

    this.providerName = this.gatewayUrl.includes('sslwireless')
      ? 'SSL Wireless (SMS Plus)'
      : 'Bangladesh HTTP SMS Gateway';

    if (this.isConfigured) {
      console.log(`[SMS Service] Live gateway configured: ${this.providerName} (Sender ID: ${this.senderId})`);
    } else if (this.isMockDevMode) {
      console.log('[SMS Service] Local development log mode enabled (SMS_MOCK_MODE=true).');
    } else {
      console.log('[SMS Service] SMS gateway unconfigured; external SMS disabled while in-app tracking remains active.');
    }
  }

  /**
   * Send an SMS notification for a specific platform event.
   * For OTP events, never uses mock mode to fake real OTP verification unless explicitly live-configured.
   */
  async sendEventSms(
    event: SmsNotificationEvent,
    phone: string,
    text: string
  ): Promise<SmsSendResult> {
    const formattedPhone = this.formatBangladeshNumber(phone);
    const maskedPhone = this.maskPhone(formattedPhone);

    if (!this.isConfigured) {
      if (this.isMockDevMode && event !== 'password_reset_otp') {
        console.log(`[SMS Mock Dev] event=${event} recipient=${maskedPhone} length=${text.length}`);
        return {
          sent: false,
          configured: false,
          mode: 'mock_dev',
          provider: 'Local Dev Logger',
          recipient: maskedPhone,
          event,
          statusMessage: 'SMS logged in local development mode (no external SMS sent).'
        };
      }

      return {
        sent: false,
        configured: false,
        mode: 'disabled',
        provider: this.providerName,
        recipient: maskedPhone,
        event,
        statusMessage: 'SMS gateway is unconfigured; SMS sending disabled. In-app status tracking is active.'
      };
    }

    try {
      const payload = {
        api_token: this.apiKey,
        sid: this.senderId,
        msisdn: formattedPhone,
        sms: text,
        csms_id: `FDBD-${event.toUpperCase().slice(0, 6)}-${Date.now()}`
      };

      const response = await fetch(this.gatewayUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8000)
      });

      if (!response.ok) {
        return {
          sent: false,
          configured: true,
          mode: 'live',
          provider: this.providerName,
          recipient: maskedPhone,
          event,
          error: `Gateway HTTP ${response.status}`,
          statusMessage: `SMS delivery failed via provider ${this.providerName}.`
        };
      }

      const data = await response.json().catch(() => ({}));
      return {
        sent: true,
        configured: true,
        mode: 'live',
        provider: this.providerName,
        recipient: maskedPhone,
        event,
        messageId: data?.smsinfo?.[0]?.sms_id || `SMS-${Date.now()}`,
        statusMessage: `SMS successfully dispatched via ${this.providerName}.`
      };
    } catch (err: any) {
      return {
        sent: false,
        configured: true,
        mode: 'live',
        provider: this.providerName,
        recipient: maskedPhone,
        event,
        error: err?.name === 'TimeoutError' ? 'Gateway timeout' : 'Network/gateway error',
        statusMessage: 'SMS delivery temporarily unavailable.'
      };
    }
  }

  /**
   * Backward-compatible sendSms wrapper
   */
  async sendSms(phone: string, text: string): Promise<SmsSendResult> {
    return this.sendEventSms('appointment_requested', phone, text);
  }

  private formatBangladeshNumber(phone: string): string {
    const digits = (phone || '').replace(/\D/g, '');
    if (digits.startsWith('880')) return digits;
    if (digits.startsWith('01')) return `88${digits}`;
    return digits;
  }

  private maskPhone(formatted: string): string {
    if (formatted.length <= 4) return '****';
    return `${formatted.slice(0, 5)}****${formatted.slice(-2)}`;
  }
}

export const smsService = new SmsService();
