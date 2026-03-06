require("dotenv").config();

const { upsertBuilderMetadata, closeDb } = require("../src/db");

function seedKnownBuilders() {
  const now = Math.floor(Date.now() / 1000);
  upsertBuilderMetadata({
    code: "bc_n0vop0yg",
    project_name: "DARKSOL",
    category: "infra",
    basename: null,
    now
  });
}

try {
  seedKnownBuilders();
  console.log("[seed] inserted/updated known builders");
  closeDb();
  process.exit(0);
} catch (error) {
  console.error(`[seed] failed: ${error instanceof Error ? error.stack : String(error)}`);
  closeDb();
  process.exit(1);
}
