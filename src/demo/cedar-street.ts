import tools from '../../fixtures/golden/cedar-street/profile-a/TOOLS.DBF?url&inline';
import toolsMemo from '../../fixtures/golden/cedar-street/profile-a/TOOLS.DBT?url&inline';
import loans from '../../fixtures/golden/cedar-street/profile-a/LOANS.DBF?url&inline';
import loansMemo from '../../fixtures/golden/cedar-street/profile-a/LOANS.DBT?url&inline';
import report from '../../fixtures/golden/cedar-street/report/cedar-street-loans-2026-04-18.pdf?url&inline';

function fixture(url: string, name: string) {
  const value = atob(url.slice(url.indexOf(',') + 1));
  return new File([Uint8Array.from(value, (char) => char.charCodeAt(0))], name);
}

export async function cedarStreetFiles(signal: AbortSignal) {
  signal.throwIfAborted();
  return { catalogue: fixture(tools, 'TOOLS.DBF'), catalogueMemo: fixture(toolsMemo, 'TOOLS.DBT'),
    loans: fixture(loans, 'LOANS.DBF'), loansMemo: fixture(loansMemo, 'LOANS.DBT'),
    report: fixture(report, 'Cedar Street control.pdf') };
}
