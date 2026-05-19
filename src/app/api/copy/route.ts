import { NextRequest, NextResponse } from "next/server";
import { writeFile, mkdir, rm } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const files = formData.getAll("images") as File[];

    if (!files.length) {
      return NextResponse.json({ error: "No files" }, { status: 400 });
    }

    // Save to temp folder
    const tempDir = join(tmpdir(), "mip-" + Date.now());
    await mkdir(tempDir, { recursive: true });

    const filePaths: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const buf = Buffer.from(await f.arrayBuffer());
      // Ensure .png extension
      const name = f.name.replace(/\.[^.]+$/, "") + ".png";
      const filePath = join(tempDir, name);
      await writeFile(filePath, buf);
      filePaths.push(filePath);
    }

    // Use PowerShell to write file list to clipboard (CF_HDROP)
    // This is exactly what Explorer does when you Ctrl+C files
    const psScript = `
      Add-Type -AssemblyName System.Windows.Forms
      $paths = [System.Collections.Specialized.StringCollection]::new()
      ${filePaths.map((p) => `$paths.Add('${p.replace(/\\/g, "\\\\")}')`).join("\n      ")}
      [System.Windows.Forms.Clipboard]::SetFileDropList($paths)
    `;

    try {
      await execFileAsync("powershell", [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        psScript,
      ]);
    } catch (psErr: any) {
      // Clean up temp files on error
      await rm(tempDir, { recursive: true, force: true });
      return NextResponse.json(
        { error: "PowerShell failed: " + psErr.stderr },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      count: files.length,
      tempDir,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Unknown error" },
      { status: 500 }
    );
  }
}
