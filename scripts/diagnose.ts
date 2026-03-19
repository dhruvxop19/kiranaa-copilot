import { db } from "../lib/db";
import { organizations, stores, items, ledgerParties } from "../lib/db/schema";
import { eq, and } from "drizzle-orm";

async function diagnose() {
    console.log("🔍 Running System Diagnostics...");

    // 1. Check DB Connection
    try {
        console.log("1. Checking Database connection...");
        const orgCount = await db.select({ count: organizations.id }).from(organizations);
        console.log(`✅ Database connected. Found ${orgCount.length} organizations.`);
    } catch (err: any) {
        console.error("❌ Database Connection Failed!");
        console.error("Error:", err.message);
        return;
    }

    // 2. Check Seed Data (Store ID 1)
    try {
        console.log("\n2. Checking for Seed Store...");
        const org = await db.query.organizations.findFirst({
            where: eq(organizations.inviteCode, "SEED-INVITE-001"),
        });

        if (org) {
            console.log(`✅ Org found: ${org.name}`);
            const store = await db.query.stores.findFirst({
                where: eq(stores.orgId, org.id),
            });
            if (store) {
                console.log(`✅ Store found: ${store.name} (id: ${store.id})`);
                const itemCount = await db.select({ count: items.id }).from(items).where(eq(items.storeId, store.id));
                console.log(`✅ Catalog has ${itemCount.length} items.`);
            } else {
                console.log("❌ Store missing for SEED org.");
            }
        } else {
            console.log("❌ SEED organization missing. Run 'bun run scripts/seed.ts'.");
        }
    } catch (err: any) {
        console.error("❌ Seed Check Failed:", err.message);
    }

    // 3. Check Claude API (Main Agent)
    try {
        console.log("\n3. Checking Claude API (Claude 3.5 Haiku)...");
        const { generateText } = await import("ai");
        const { anthropic } = await import("@ai-sdk/anthropic");

        try {
            const { text } = await generateText({
                model: anthropic("claude-3-5-haiku-20241022"),
                prompt: "hi",
            });
            console.log(`✅ Claude 3.5 Haiku working. Response: ${text}`);
        } catch (subErr: any) {
            if (subErr.statusCode === 404) {
                console.log("⚠️ Claude 3.5 Haiku not found, checking Claude 3 Haiku...");
                const { text } = await generateText({
                    model: anthropic("claude-3-haiku-20240307"),
                    prompt: "hi",
                });
                console.log(`✅ Claude 3 Haiku working. Response: ${text}`);
            } else {
                throw subErr;
            }
        }
    } catch (err: any) {
        console.error("❌ Claude API Failed!");
        console.error("Error:", err.message);
    }

    // 4. Check Gemini API (Voice STT)
    try {
        console.log("\n4. Checking Gemini API (gemini-flash-latest)...");
        const { generateText } = await import("ai");
        const { google } = await import("@ai-sdk/google");

        const { text } = await generateText({
            model: google("gemini-flash-latest"),
            prompt: "hi",
        });
        console.log(`✅ Gemini API working. Response: ${text}`);
    } catch (err: any) {
        console.error("❌ Gemini API Failed!");
        console.error("Error:", err.message);
    }

    console.log("\n✅ Diagnostics finished.");
    process.exit(0);
}

diagnose();
