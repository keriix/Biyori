import { execFileSync } from "node:child_process";

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const run = (...args) => execFileSync("git", args, { stdio: "inherit" });

if (git("branch", "--show-current") !== "master" || git("status", "--porcelain")) {
  throw new Error("Start on master with a clean working tree. Commit or stash your work first.");
}
if (!git("remote").split(/\s+/).includes("upstream")) {
  run("remote", "add", "upstream", "https://github.com/Venipa/Biyori.git");
}
if (!/^https:\/\/github\.com\/Venipa\/Biyori(?:\.git)?$/i.test(git("remote", "get-url", "upstream"))) {
  throw new Error("Check upstream. Expected https://github.com/Venipa/Biyori.git");
}
run("fetch", "--no-tags", "upstream", "refs/heads/master:refs/remotes/upstream/master");
run("merge", "--no-edit", "upstream/master");
console.log("Review and test locally before pushing to origin. No release was published.");
