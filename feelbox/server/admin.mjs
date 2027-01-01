/**
 * Says who runs this server. In the lobby container:
 *   node server/admin.mjs                  list the admins
 *   node server/admin.mjs add <username>
 *   node server/admin.mjs remove <username>
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAccountBook, defaultAccountPath } from "./accounts.mjs";

const book = createAccountBook(defaultAccountPath(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")));
const [action, username] = process.argv.slice(2);

function fail(text) {
  console.error(text);
  process.exit(1);
}

if (!action) {
  const names = book.admins();
  console.log(names.length ? `Admins: ${names.join(", ")}` : "No admin yet. Name one: node server/admin.mjs add <username>");
} else if ((action !== "add" && action !== "remove") || !username) {
  fail("Usage: node server/admin.mjs [add|remove <username>]");
} else if (!book.setAdmin(username, action === "add")) {
  fail(`There is no account called "${username}".`);
} else {
  console.log(action === "add" ? `${username} is now an admin. They see it after reloading the page.` : `${username} is no longer an admin.`);
}
