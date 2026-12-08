// Creates the Notion database the app uses, inside a page you choose.
//
// 1. Create an integration at https://www.notion.so/profile/integrations and copy its secret.
// 2. Open the Notion page that should hold the database, click ••• > Connections, and add the integration.
// 3. Run:  NOTION_TOKEN=secret_xxx NOTION_PARENT_PAGE_ID=<page id> npm run notion:setup
// 4. Put the printed NOTION_DATABASE_ID in .env.local and in Vercel's environment variables.
import { Client } from "@notionhq/client";

const token = process.env.NOTION_TOKEN;
const parent = process.env.NOTION_PARENT_PAGE_ID;
if (!token || !parent) {
  console.error("Set NOTION_TOKEN and NOTION_PARENT_PAGE_ID first.");
  process.exit(1);
}

const select = (names) => ({ select: { options: names.map((name) => ({ name })) } });
const notion = new Client({ auth: token });

const db = await notion.databases.create({
  parent: { type: "page_id", page_id: parent },
  title: [{ type: "text", text: { content: "Job applications" } }],
  initial_data_source: {
    properties: {
      Role: { title: {} },
      Company: { rich_text: {} },
      Scheduler: select(["react-native", "nodejs", "mern", "fullstack-ai", "voice-ai"]),
      Status: select(["new", "applying", "applied", "interview", "offer", "rejected", "skipped"]),
      Source: select(["Remotive", "RemoteOK", "Arbeitnow"]),
      Location: { rich_text: {} },
      "Job link": { url: {} },
      Match: { number: {} },
      "Why it matches": { rich_text: {} },
      Posted: { date: {} },
      Found: { date: {} },
      "Applied on": { date: {} },
      "Applied via": select(["claude", "manual"]),
      Salary: { rich_text: {} },
      "Job ID": { rich_text: {} },
      Tags: { multi_select: {} },
      Description: { rich_text: {} },
      Notes: { rich_text: {} },
    },
  },
});

console.log(`Created. NOTION_DATABASE_ID=${db.id}`);
