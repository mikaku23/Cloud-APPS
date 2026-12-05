# AI Robot Expression Map

The robot is a visual companion for the Asisten AI page. It is not a face-recognition or sentiment-analysis system. Expression changes are based on the current app state and lightweight local keyword cues only; no emotion label is sent to the AI provider.

| Expression | Typical UI cue |
|---|---|
| Neutral | Default / idle |
| Joyful | A completed action or positive result |
| Excited | Encouraging or especially positive wording |
| Affectionate | User thanks or compliments the assistant |
| Curious | A question or a new prompt |
| Thinking | Waiting for the AI response |
| Friendly | Normal conversation |
| Surprised | “Wow”, “wah”, or surprising wording |
| Wink | Playful wording or a joke |
| Confused | Clarification is needed |
| Angry | Explicitly frustrated wording; used sparingly |
| Sad | Request failure or apology |
| Sleepy | Resting/idle expression available for future use |
| Calm | Neutral, reassuring state available for future use |
| Love | Affectionate wording |
| Celebrating | Success state available for future use |

The artwork is served as 160×160 transparent WebP. The assistant hero animation uses CSS transforms and is disabled under `prefers-reduced-motion`.
