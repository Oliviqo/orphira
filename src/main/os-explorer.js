const { shell } = require('electron');
const path = require('path');
const fs = require('fs');
const { execFile } = require('child_process');

/**
 * Находит общий родительский каталог для массива путей папок.
 * Предотвращает открытие десятков окон, если треки исполнителя разбросаны по множеству каталогов.
 */
function getCommonParentDirectory(dirPaths) {
  if (!dirPaths || dirPaths.length === 0) return null;
  const splitPaths = dirPaths.map(d => path.resolve(d).split(path.sep).filter(Boolean));
  const first = splitPaths[0];
  const commonSegments = [];
  for (let i = 0; i < first.length; i++) {
    const segment = first[i];
    if (splitPaths.every(sp => sp[i] === segment)) {
      commonSegments.push(segment);
    } else {
      break;
    }
  }
  if (commonSegments.length <= 1) return null;
  let result = commonSegments.join(path.sep);
  if (process.platform === 'win32' && !result.includes(path.sep)) {
    result += path.sep;
  } else if (process.platform !== 'win32') {
    result = '/' + result;
  }
  if (result === 'C:\\' || result === '/' || commonSegments.length <= 1) {
    return null;
  }
  return result;
}

/**
 * Открывает Проводник Windows через COM Shell.Application и выделяет сразу все файлы папки.
 */
function showInWindowsExplorer(folderPath, fileNames, fallbackPath) {
  return new Promise((resolve) => {
    try {
      const payload = {
        folder: folderPath,
        files: fileNames
      };
      const jsonBase64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64');
      const psScript = `
$ErrorActionPreference = 'SilentlyContinue'
$raw = [System.Convert]::FromBase64String('${jsonBase64}')
$json = [System.Text.Encoding]::UTF8.GetString($raw)
$data = ConvertFrom-Json -InputObject $json
$folder = [System.IO.Path]::GetFullPath($data.folder)
$targetPath = $folder.TrimEnd('\\').ToLower()
$fileNames = $data.files

$shell = New-Object -ComObject Shell.Application
$target = $null

foreach ($w in $shell.Windows()) {
    try {
        $p = $w.Document.Folder.Self.Path
        if ($p -and ([System.IO.Path]::GetFullPath($p).TrimEnd('\\').ToLower() -eq $targetPath)) {
            $target = $w
            break
        }
    } catch {}
}

if (-not $target) {
    $shell.Open($folder)
    for ($i = 0; $i -lt 30; $i++) {
        Start-Sleep -Milliseconds 100
        foreach ($w in $shell.Windows()) {
            try {
                $p = $w.Document.Folder.Self.Path
                if ($p -and ([System.IO.Path]::GetFullPath($p).TrimEnd('\\').ToLower() -eq $targetPath)) {
                    $target = $w
                    break
                }
            } catch {}
        }
        if ($target) { break }
    }
}

if ($target) {
    Start-Sleep -Milliseconds 150
    $first = $true
    foreach ($f in $fileNames) {
        try {
            $item = $target.Document.Folder.ParseName($f)
            if ($item) {
                if ($first) {
                    $target.Document.SelectItem($item, 29)
                    $first = $false
                } else {
                    $target.Document.SelectItem($item, 1)
                }
            }
        } catch {}
    }
}
`;
      const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
      execFile('powershell.exe', [
        '-NoProfile',
        '-NonInteractive',
        '-WindowStyle', 'Hidden',
        '-EncodedCommand', encoded
      ], { timeout: 6000 }, (err) => {
        if (err && fallbackPath) {
          shell.showItemInFolder(fallbackPath);
        }
        resolve(!err);
      });
    } catch (e) {
      if (fallbackPath) shell.showItemInFolder(fallbackPath);
      resolve(false);
    }
  });
}

/**
 * Открывает Finder на macOS через AppleScript и выделяет переданный список файлов.
 */
function showInMacFinder(filePaths, fallbackPath) {
  return new Promise((resolve) => {
    try {
      const listItems = filePaths.map(p => `POSIX file "${p.replace(/["\\]/g, '\\$&')}" as alias`).join(', ');
      const script = `
tell application "Finder"
    activate
    set fileList to {${listItems}}
    reveal fileList
end tell
`;
      execFile('osascript', ['-e', script], { timeout: 5000 }, (err) => {
        if (err && fallbackPath) {
          shell.showItemInFolder(fallbackPath);
        }
        resolve(!err);
      });
    } catch (e) {
      if (fallbackPath) shell.showItemInFolder(fallbackPath);
      resolve(false);
    }
  });
}

/**
 * Резервный вызов для Linux-окружений.
 */
function showInLinux(folderPath, filePaths, fallbackPath) {
  return new Promise((resolve) => {
    try {
      if (fallbackPath) {
        shell.showItemInFolder(fallbackPath);
      } else {
        shell.openPath(folderPath);
      }
      resolve(true);
    } catch (e) {
      resolve(false);
    }
  });
}

/**
 * Главная точка входа: открывает проводник с одновременным выделением группы файлов.
 */
async function showItemsInFolder(filePaths) {
  if (!Array.isArray(filePaths) || filePaths.length === 0) {
    return false;
  }

  const validPaths = [...new Set(
    filePaths
      .filter(p => typeof p === 'string' && p.trim().length > 0)
      .map(p => path.normalize(p.trim()))
  )];

  if (validPaths.length === 0) {
    return false;
  }

  if (validPaths.length === 1) {
    return shell.showItemInFolder(validPaths[0]);
  }

  const byFolder = new Map();
  for (const filePath of validPaths) {
    const folder = path.dirname(filePath);
    if (!byFolder.has(folder)) {
      byFolder.set(folder, []);
    }
    byFolder.get(folder).push(filePath);
  }

  const platform = process.platform;
  const MAX_FOLDERS = 5;

  if (byFolder.size > MAX_FOLDERS) {
    const commonDir = getCommonParentDirectory(Array.from(byFolder.keys()));
    if (commonDir && fs.existsSync(commonDir)) {
      return await shell.openPath(commonDir);
    }
  }

  let count = 0;
  for (const [folderPath, tracksInFolder] of byFolder.entries()) {
    if (count >= MAX_FOLDERS) break;
    count++;

    if (platform === 'win32') {
      const fileNames = tracksInFolder.map(p => path.basename(p));
      await showInWindowsExplorer(folderPath, fileNames, tracksInFolder[0]);
    } else if (platform === 'darwin') {
      await showInMacFinder(tracksInFolder, tracksInFolder[0]);
    } else {
      await showInLinux(folderPath, tracksInFolder, tracksInFolder[0]);
    }
  }

  return true;
}

module.exports = { showItemsInFolder };