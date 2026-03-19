import { db } from "../lib/db";
import { transactions, items } from "../lib/db/schema";
import { eq, desc } from "drizzle-orm";

async function check() {
    const targetItemId = 42; // Sugar Packs
    const txns = await db.select()
        .from(transactions)
        .where(eq(transactions.itemId, targetItemId))
        .orderBy(desc(transactions.ts))
        .limit(20);

    console.log(`TRANSACTIONS FOR ITEM ${targetItemId}:`);
    txns.forEach(t => {
        console.log(`Type: ${t.type}, Qty: ${t.qty}, Ts: ${t.ts}`);
    });

    const riceId = 40;
    const riceTxns = await db.select()
        .from(transactions)
        .where(eq(transactions.itemId, riceId))
        .orderBy(desc(transactions.ts))
        .limit(20);
    console.log(`TRANSACTIONS FOR ITEM ${riceId}:`);
    riceTxns.forEach(t => {
        console.log(`Type: ${t.type}, Qty: ${t.qty}, Ts: ${t.ts}`);
    });
}

check().catch(console.error);
