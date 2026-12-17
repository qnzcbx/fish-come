# 每次保留两块 GPU 的 3D 引擎占用，按进程区分验收浏览器与其他程序。
param([int]$Samples=180,[string]$Name='load',[string]$Folder='01-B',[int]$Interval=3)
$target=Join-Path $PSScriptRoot "../artifacts/$Folder/$Name.csv"
for ($i=0;$i -lt $Samples;$i++){
  $time=[DateTimeOffset]::Now.ToUnixTimeMilliseconds()
  $engines=Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine
  $rows=foreach ($engine in $engines){
    if($engine.Name -match '^pid_(\d+)_luid_(.+)_eng_\d+_engtype_3D$' -and $engine.UtilizationPercentage -gt 0){
      $procId=$Matches[1]
      $card=$Matches[2]
      $process=Get-Process -Id $procId -ErrorAction SilentlyContinue
      [PSCustomObject]@{ms=$time;card=$card;id=$procId;name=$process.ProcessName;percent=$engine.UtilizationPercentage}
    }
  }
  if(!$rows){$rows=[PSCustomObject]@{ms=$time;card='';id=0;name='idle';percent=0}}
  $rows|Export-Csv -LiteralPath $target -Append -Encoding UTF8
  Start-Sleep -Seconds $Interval
}
