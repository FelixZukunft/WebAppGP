// BUJIU mail relay: sends the login codes from the team's Gmail account (bujiufriends@gmail.com).
// Free hosts block SMTP, so the server sends each code here over HTTPS, and this script mails it.
// Set-up: see DEPLOY.md, step 2. Paste this whole file into https://script.google.com (signed in as
// bujiufriends@gmail.com), put the secret into Project Settings -> Script Properties as SECRET,
// and deploy it as a web app (Execute as: Me, Who has access: Anyone).
//
// Limits: a normal Gmail account may send about 100 emails a day this way. The script only mails
// @ntu.edu.tw addresses, so even with the secret nobody can use it to send mail elsewhere.

function doGet(e) {
  // the server checks the connection when it starts: GET ?secret=...
  // (run from the editor, e is empty: then it only answers "wrong secret")
  var given = e && e.parameter ? e.parameter.secret : undefined;
  return text(isRightSecret(given) ? "ok" : "wrong secret");
}

function doPost(e) {
  var data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (error) {
    return text("bad request");
  }
  if (!isRightSecret(data.secret)) return text("wrong secret");
  var to = String(data.to || "").toLowerCase();
  if (!/^[a-z0-9]{9}@ntu\.edu\.tw$/.test(to)) return text("only NTU student addresses");
  if (MailApp.getRemainingDailyQuota() < 1) return text("daily mail quota used up");

  MailApp.sendEmail({
    to: to,
    subject: String(data.subject || "BUJIU").slice(0, 200),
    body: String(data.text || ""),
    htmlBody: String(data.html || ""),
    name: "BUJIU",
  });
  return text("ok");
}

/** Run this once in the editor: it asks for the permission to send mail and shows today's remaining quota. */
function checkQuota() {
  Logger.log("Emails left today: " + MailApp.getRemainingDailyQuota());
  Logger.log("SECRET is " + (secret() ? "set" : "NOT SET: add it under Project Settings -> Script Properties"));
}

function secret() {
  return PropertiesService.getScriptProperties().getProperty("SECRET");
}

function isRightSecret(given) {
  var expected = secret();
  return Boolean(expected) && given === expected;
}

function text(value) {
  return ContentService.createTextOutput(value);
}
