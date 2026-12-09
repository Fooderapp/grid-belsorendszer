// Perjeles parancsok regisztrálása a Discord szerveren: `npm run discord:commands`
// Szükséges: DISCORD_APPLICATION_ID, DISCORD_BOT_TOKEN, DISCORD_GUILD_ID a környezetben.
const { DISCORD_APPLICATION_ID: app, DISCORD_BOT_TOKEN: token, DISCORD_GUILD_ID: guild } = process.env;
const commands = [
  { name: "pool", description: "Szabad taskok listája" },
  { name: "sajat", description: "A nálad lévő taskok" },
  { name: "pontjaim", description: "Saját pontjaid és várható kifizetésed az aktív időszakban" },
];
const res = await fetch(`https://discord.com/api/v10/applications/${app}/guilds/${guild}/commands`, {
  method: "PUT",
  headers: { Authorization: `Bot ${token}`, "Content-Type": "application/json" },
  body: JSON.stringify(commands),
});
console.log(res.status, await res.text());
