// Saves the Gmail app password into .env without showing it on screen, then switches sending on:
//   npm run mail:password
// The password only ever lands in .env, which git ignores.
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const envFile = new URL("../../.env", import.meta.url).pathname;

function askHidden(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  let asked = false;
  // print the question once, then nothing of what is typed
  (rl as unknown as { _writeToOutput: (text: string) => void })._writeToOutput = (text) => {
    if (!asked) {
      process.stdout.write(text);
      asked = true;
    }
  };
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

// A Gmail app password is 16 letters. Keep only the letters: Google shows it in groups with spaces,
// and some terminals (the one in VS Code, for example) wrap pasted text in invisible control characters.
const typed = await askHidden("Paste the Gmail app password (16 letters, typing stays hidden), then press Enter: ");
const password = typed.replace(/[^a-zA-Z]/g, "");
if (password.length !== 16) {
  console.error(
    `Got ${password.length} letters (${typed.length} characters in all), but a Gmail app password has 16. Nothing was changed.\n` +
      (typed.length === 0
        ? "Nothing arrived. Paste with Cmd+V, or right-click and choose Paste, then press Enter."
        : "Copy the password again from Google and paste it once."),
  );
  process.exit(1);
}

let text = readFileSync(envFile, "utf8");
text = /^SMTP_PASS=.*$/m.test(text) ? text.replace(/^SMTP_PASS=.*$/m, `SMTP_PASS=${password}`) : `${text}\nSMTP_PASS=${password}\n`;
// switch sending on
if (/^# ?SMTP_HOST=/m.test(text)) text = text.replace(/^# ?SMTP_HOST=/m, "SMTP_HOST=");
else if (!/^SMTP_HOST=/m.test(text)) text += "SMTP_HOST=smtp.gmail.com\n";
writeFileSync(envFile, text);

console.log("Saved in .env. Now check it:  npm run mail:test -- <your student ID>");
