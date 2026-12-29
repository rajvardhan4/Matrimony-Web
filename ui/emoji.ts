/* A small set that fits these chats. Whole characters, no pictures and no outside service. */
export const EMOJI = '😊 😀 😄 😁 😂 🤣 🙂 😉 😍 🥰 😘 😇 🤗 🤩 😎 🤔 🤭 😅 😌 😴 😢 😭 🥺 😔 😳 😮 😡 🙈 🙏 👍 👎 👌 👏 🙌 🤝 👋 ✌️ 🤞 💪 ☝️ ✍️ 👀 ❤️ 🧡 💛 💚 💙 💜 💕 💖 💐 🌹 🌸 🌼 🌞 🌙 ⭐ ✨ 🎉 🎊 🎂 🎁 🎈 🪔 🕉️ 💍 👰 🤵 👪 👨‍👩‍👧 👵 👴 🏠 🏡 💼 🎓 📚 📞 📅 ⏰ ✈️ 🚗 🚆 🏏 🎵 🎬 📷 ☕ 🍵 🍽️ 🍛 🍕 🍰 🍫 🍎 ✅ ❌ ❓ 💯 🔥'.split(' ');
/** One to a few emoji and nothing else are shown large. */
export const onlyEmoji = (x: string) => x.length < 24 && /\p{Extended_Pictographic}/u.test(x) && !/[^\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f\s]/u.test(x);
