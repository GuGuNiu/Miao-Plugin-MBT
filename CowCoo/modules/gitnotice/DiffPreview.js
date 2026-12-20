const Max_Diff_Lines = 30;
const Max_Diff_Hunks = 2;
const Max_Diff_Line_Chars = 1200;
const Max_Summary_Files = 30;

export function Parse_Unified_Diff_Summary(diffText = "") {
  const source = String(diffText ?? "").replace(/\r\n?/g, "\n");
  const files = [];
  let current = null;
  let additions = 0;
  let deletions = 0;
  let filesTruncated = false;
  const flush = () => {
    if (!current) return;
    if (files.length >= Max_Summary_Files) {
      filesTruncated = true;
      current = null;
      return;
    }
    files.push(current);
    current = null;
  };
  for (const line of source.split("\n")) {
    if (line.startsWith("diff --git ")) {
      flush();
      const matched = /^diff --git a\/(.+?) b\/(.+)$/.exec(line);
      const pathText = matched ? matched[2] : "";
      current = pathText ? { path: pathText, status: "modified", additions: 0, deletions: 0, patch: "" } : null;
      continue;
    }
    if (!current) continue;
    if (line.startsWith("new file mode")) {
      current.status = "added";
      continue;
    }
    if (line.startsWith("deleted file mode")) {
      current.status = "removed";
      continue;
    }
    if (line.startsWith("rename from")) {
      current.status = "renamed";
      continue;
    }
    if (line.startsWith("+++") || line.startsWith("---") || line.startsWith("@@") || line.startsWith("\\")) continue;
    if (line.startsWith("+")) {
      current.additions += 1;
      additions += 1;
    } else if (line.startsWith("-")) {
      current.deletions += 1;
      deletions += 1;
    }
  }
  flush();
  return {
    files,
    additions,
    deletions,
    changedFiles: files.length,
    filesTruncated
  };
}

export function Parse_Diff_Preview(patchText = "") {
  const source = String(patchText ?? "").replace(/\r\n?/g, "\n");
  const rows = [];
  let oldLine = 0;
  let newLine = 0;
  let hunkCount = 0;
  let omittedHunks = 0;
  let omittedLines = 0;
  let truncatedContent = false;
  let insideHunk = false;

  for (const line of source.split("\n")) {
    const hunkMatch = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunkMatch) {
      hunkCount += 1;
      oldLine = Number(hunkMatch[1]);
      newLine = Number(hunkMatch[2]);
      insideHunk = true;
      if (hunkCount <= Max_Diff_Hunks && rows.length < Max_Diff_Lines) {
        rows.push({ type: "hunk", text: line });
      } else if (hunkCount > Max_Diff_Hunks) {
        omittedHunks += 1;
      }
      continue;
    }
    if (!insideHunk || line.startsWith("\\")) continue;

    let type = "";
    let oldNumber = null;
    let newNumber = null;
    let sign = "";
    if (line.startsWith("+")) {
      type = "add";
      newNumber = newLine++;
      sign = "+";
    } else if (line.startsWith("-")) {
      type = "del";
      oldNumber = oldLine++;
      sign = "−";
    } else if (line.startsWith(" ")) {
      type = "context";
      oldNumber = oldLine++;
      newNumber = newLine++;
    } else {
      continue;
    }

    if (hunkCount > Max_Diff_Hunks || rows.length >= Max_Diff_Lines) {
      omittedLines += 1;
      continue;
    }
    let text = line.slice(1);
    if (text.length > Max_Diff_Line_Chars) {
      text = `${text.slice(0, Max_Diff_Line_Chars)}…`;
      truncatedContent = true;
    }
    rows.push({ type, oldNumber, newNumber, sign, text });
  }

  return {
    rows,
    omittedHunks,
    omittedLines,
    truncatedContent,
    truncated: truncatedContent || omittedHunks > 0 || omittedLines > 0
  };
}
