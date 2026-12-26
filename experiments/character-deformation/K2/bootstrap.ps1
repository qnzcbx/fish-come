# 项目内单独缓存，前置条件是本机 Python、Git、curl.exe 和项目 pnpm 依赖。
param([switch]$Prediction)
$ErrorActionPreference = 'Stop'
$lab = $PSScriptRoot
$project = (Resolve-Path "$lab/../../..").Path
$cache = "$project/.cache/gnm"
$py = "$cache/venv/Scripts/python.exe"
$uv = "$cache/uvpkg/bin/uv.exe"
$commit='69a73d4e70c0daacdb2af9e71cc8e52260868781'
$revision='8d61589a34a9d2edbaf29a36bf280421f3aab632'
$env:UV_PYTHON_INSTALL_DIR = "$cache/python"
$env:UV_NATIVE_TLS = 'true'
function Assert-GnmSuccess {
    if ($LASTEXITCODE -ne 0) {throw "上一步失败，退出码 $LASTEXITCODE"}
}
New-Item -ItemType Directory -Force -Path $cache | Out-Null
if (!(Test-Path -LiteralPath "$cache/src/.git")) {
    git init "$cache/src"
    Assert-GnmSuccess
    git -C "$cache/src" fetch --depth=1 https://github.com/google/GNM $commit
    Assert-GnmSuccess
    git -C "$cache/src" checkout --detach FETCH_HEAD
    Assert-GnmSuccess
}
if ((git -C "$cache/src" rev-parse HEAD) -ne $commit) {throw "缓存源码版本与实验记录不符，保留现有缓存。"}
if (!(Test-Path -LiteralPath $uv)) {
    python -m pip install --target "$cache/uvpkg" uv
    Assert-GnmSuccess
}
if (!(Test-Path -LiteralPath $py)) {
    & $uv venv --python 3.12.16 "$cache/venv"
    Assert-GnmSuccess
}
& $uv pip install --python $py -r "$lab/requirements.txt"
Assert-GnmSuccess
$hashes = @{
    'gnm_body.npz'='262c7a3ff1a3b28926b3b251324a58c465eace7a8d1950c9da28f41db3556353'
    'gnm_head.npz'='89bfb586614cf9baf7afbbe552877d6e96ea9d1877117fb8d01ebca0b0a2fc44'
}
foreach ($f in $hashes.Keys) {
    if (!(Test-Path -LiteralPath "$cache/$f")) {
        curl.exe -fsSL --retry 3 "https://huggingface.co/google/gnm-v4/resolve/$revision/v4_0/$f" -o "$cache/$f.part"
        Assert-GnmSuccess
        if ((Get-FileHash "$cache/$f.part").Hash -ne $hashes[$f]) {throw "下载校验失败 $f"}
        Rename-Item -LiteralPath "$cache/$f.part" -NewName $f
    }
    if ((Get-FileHash "$cache/$f").Hash -ne $hashes[$f]) {throw "缓存校验失败 $f"}
}
if ($Prediction) {
    if (!(Test-Path -LiteralPath "$cache/pred/deps/ai_edge_litert")) {
        & $uv pip install --python $py --target "$cache/pred/deps" -r "$lab/head/prediction-lock.txt"
        Assert-GnmSuccess
    }
    & $py "$lab/head/download.py"
    Assert-GnmSuccess
}
& $py --version
Write-Output "GNM 4.0 就绪。$py"
