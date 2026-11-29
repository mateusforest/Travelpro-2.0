$ErrorActionPreference = 'Stop'
$sourcePath = Join-Path $PSScriptRoot 'upstream'
$expectedCommit = 'c6a7555f545ea8ea96207f198c2d8e42d16b091f'
if (-not (Test-Path -LiteralPath $sourcePath)) {
  git clone --depth 1 --branch 3.3.1 https://github.com/docusealco/docuseal.git $sourcePath
  if ($LASTEXITCODE -ne 0) { throw 'Não foi possível baixar o DocuSeal.' }
}
$actualCommit = git -C $sourcePath rev-parse HEAD
if ($LASTEXITCODE -ne 0 -or $actualCommit -ne $expectedCommit) { throw 'A versão da pasta upstream não corresponde à versão revisada. Nenhum arquivo foi alterado.' }
$changes = git -C $sourcePath status --porcelain
if ($changes) { throw 'Existem alterações locais no DocuSeal. Revise-as antes de compilar.' }
Write-Host 'DocuSeal 3.3.1 baixado e conferido. Licença e atribuição preservadas.'
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  Write-Host 'Docker não está instalado. Instale um mecanismo de containers Linux para iniciar o painel.'
  exit 2
}
docker compose -f (Join-Path $PSScriptRoot 'compose.yml') config --quiet
if ($LASTEXITCODE -ne 0) { throw 'Configuração de containers inválida.' }
Write-Host 'Preparação concluída. Para iniciar: docker compose -f services/docuseal/compose.yml up --build -d'
