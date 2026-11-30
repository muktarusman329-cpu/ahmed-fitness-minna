import { ingestManualCandidates } from "./demo-images/manual";
import {
  loadLocalEnv,
  manualCandidatesFile,
  manualOriginalsDir,
  manualSourcesFile,
  readTodo,
  writeJson,
} from "./demo-images/shared";

loadLocalEnv();

async function main(): Promise<void> {
  const todo = await readTodo();
  const result = await ingestManualCandidates(todo);

  if (result.files === 0) {
    console.log("\nNo manual images found. This is not an error.");
    console.log(`\nTo supply your own originals (for example manual Unsplash downloads):`);
    console.log(`  1. Put image files in ${manualOriginalsDir}/<slot>/ or flat in that folder.`);
    console.log(`  2. Create ${manualSourcesFile} with these columns:`);
    console.log("     slot,file,source_page_url,photographer,license_name,license_url");
    console.log("  3. Run npm run demo:ingest again.");
    console.log(
      "\nEvery image file must have a matching CSV row or the ingest fails with a clear error.\n",
    );
    return;
  }

  await writeJson(manualCandidatesFile, {
    generatedAt: new Date().toISOString(),
    slots: result.candidates,
    warnings: result.warnings,
  });

  for (const warning of result.warnings) console.warn(`warning   ${warning}`);

  console.log(`\nManual ingest: ${result.files} image(s)`);
  for (const slotId of result.slotsWithImages) {
    const list = result.candidates[slotId] ?? [];
    console.log(`  ${slotId.padEnd(22)} ${list.length}`);
  }
  console.log(`\nCandidates: ${manualCandidatesFile}`);
  console.log(
    "Run npm run demo:fetch to merge these with the API candidates and rebuild the contact sheet.\n",
  );
}

main().catch((error: unknown) => {
  console.error(
    `\nIngest failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exit(1);
});
