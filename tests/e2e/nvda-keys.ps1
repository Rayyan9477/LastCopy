param(
  [Parameter(Mandatory)][uint32] $BrowserProcessId,
  [string] $Keys,
  [int] $WaitSeconds = 0
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -Namespace LastCopyTest -Name Window -MemberDefinition @'
[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
[DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr window, out uint processId);
[DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(IntPtr window, System.Text.StringBuilder text, int size);
'@

function Test-LastCopyForeground {
  $window = [LastCopyTest.Window]::GetForegroundWindow()
  [uint32] $owner = 0
  $null = [LastCopyTest.Window]::GetWindowThreadProcessId($window, [ref] $owner)
  if ($owner -ne $BrowserProcessId) { return $false }
  $title = [System.Text.StringBuilder]::new(256)
  $null = [LastCopyTest.Window]::GetWindowText($window, $title, $title.Capacity)
  return $title.ToString() -match '^Last Copy.*(Chromium|Chrome)'
}

$deadline = [DateTime]::UtcNow.AddSeconds($WaitSeconds)
while (!(Test-LastCopyForeground)) {
  if ([DateTime]::UtcNow -ge $deadline) {
    throw 'The Last Copy test browser is not foreground. No keys were sent.'
  }
  Start-Sleep -Milliseconds 250
}
if ($Keys) { [System.Windows.Forms.SendKeys]::SendWait($Keys) }
