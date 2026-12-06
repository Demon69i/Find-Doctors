import { runUnifiedCsvImport } from './import-csv-datasets.js';

export function reconcileAndGenerateCatalog() {
  console.log('[Catalog] Running idempotent unified CSV reconciliation & catalog export...');
  const report = runUnifiedCsvImport({ dryRun: false });

  console.log('--- UNIFIED IMPORT & CATALOG SUMMARY ---');
  console.log(`Doctors: ${report.beforeStats.doctors} -> ${report.afterStats.doctors}`);
  console.log(`Facilities: ${report.beforeStats.facilities} -> ${report.afterStats.facilities}`);
  console.log(`Chambers: ${report.beforeStats.chambers} -> ${report.afterStats.chambers} (Multi-chamber doctors: ${report.afterStats.multiChamberDoctors})`);
  console.log(`Users preserved: ${report.afterStats.users}, Appointments preserved: ${report.afterStats.appointments}`);
  console.log('----------------------------------------');

  return report;
}

// Run directly if invoked from CLI
if (process.argv[1] && process.argv[1].endsWith('generate-catalog.js')) {
  reconcileAndGenerateCatalog();
}
