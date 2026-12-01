/**
 * The 50 motion verbs of the atlas. Each becomes one cell: the same start image,
 * animated with this prompt.
 *
 * Prompts describe only motion: what moves and how the camera behaves. They never
 * describe what the image already shows, so they work on any start image.
 * Two sets:
 *   scene      (default) a scene with a main character and surroundings: water, smoke, cloth, sky
 *   character  one character on a plain backdrop, such as a puppet or toy: no world to move,
 *              so World verbs are swapped for verbs about the character's material
 * Pick one with --set, edit them here, or pass your own with --verbs my-verbs.json (same shape).
 */

export const GROUPS = ["Camera", "Subject", "Character", "World", "Material", "Time and mischief"] as const;
export type Group = (typeof GROUPS)[number];

export interface Verb {
  /** Short, unique, URL-safe. Used for file names. */
  id: string;
  /** The label shown on the cell. */
  verb: string;
  group: Group;
  /** The motion prompt sent to mischief. */
  prompt: string;
}

export const VERBS: Verb[] = [
  // Camera: the scene holds still, the camera moves.
  { id: "push-in", verb: "Push in", group: "Camera", prompt: "The camera pushes in slowly and steadily toward the center of the frame. The scene stays still." },
  { id: "pull-out", verb: "Pull out", group: "Camera", prompt: "The camera pulls back slowly, revealing more of the scene around the edges." },
  { id: "pan-left", verb: "Pan left", group: "Camera", prompt: "The camera pans smoothly to the left across the scene at an even speed." },
  { id: "pan-right", verb: "Pan right", group: "Camera", prompt: "The camera pans smoothly to the right across the scene at an even speed." },
  { id: "tilt-up", verb: "Tilt up", group: "Camera", prompt: "The camera tilts up slowly from the ground toward the sky." },
  { id: "tilt-down", verb: "Tilt down", group: "Camera", prompt: "The camera tilts down slowly from the sky toward the ground." },
  { id: "orbit", verb: "Orbit", group: "Camera", prompt: "The camera orbits a quarter turn around the main subject, keeping it centered, with strong parallax in the background." },
  { id: "crane-up", verb: "Crane up", group: "Camera", prompt: "The camera rises straight up like a crane, ending in a high angle looking down on the scene." },
  { id: "dolly-zoom", verb: "Dolly zoom", group: "Camera", prompt: "Dolly zoom: the main subject stays the same size while the background stretches away behind it." },
  { id: "handheld", verb: "Handheld", group: "Camera", prompt: "Handheld camera with small natural shakes and drift, as if filmed by someone standing in the scene." },
  { id: "whip-pan", verb: "Whip pan", group: "Camera", prompt: "The camera holds, then whips fast to the right with heavy motion blur, and settles." },
  { id: "rack-focus", verb: "Rack focus", group: "Camera", prompt: "Focus shifts from the foreground to the background: the near objects blur as the far ones sharpen." },
  { id: "roll", verb: "Roll", group: "Camera", prompt: "The camera rolls slowly clockwise until the horizon is tilted at a steep angle." },
  { id: "fly-through", verb: "Fly through", group: "Camera", prompt: "The camera flies forward fast and low through the scene, passing between the objects." },

  // Subject: the main character acts, the camera stays put.
  { id: "wave", verb: "Wave", group: "Subject", prompt: "The main character raises a hand and waves at the camera. The camera stays still." },
  { id: "laugh", verb: "Laugh", group: "Subject", prompt: "The main character bursts out laughing, shoulders shaking, head tipping back." },
  { id: "turn", verb: "Turn", group: "Subject", prompt: "The main character turns their head to look straight at the camera." },
  { id: "nod", verb: "Nod", group: "Subject", prompt: "The main character nods slowly twice, as if agreeing." },
  { id: "blink", verb: "Blink", group: "Subject", prompt: "The main character blinks twice, slowly. Everything else stays still." },
  { id: "shrug", verb: "Shrug", group: "Subject", prompt: "The main character shrugs, raising both shoulders and opening their hands." },
  { id: "dance", verb: "Dance", group: "Subject", prompt: "The main character starts dancing, bouncing to a beat and swinging their arms." },
  { id: "jump", verb: "Jump", group: "Subject", prompt: "The main character crouches and jumps straight up, then lands." },
  { id: "sneeze", verb: "Sneeze", group: "Subject", prompt: "The main character winds up and sneezes hard, jolting forward." },
  { id: "startle", verb: "Startle", group: "Subject", prompt: "The main character is startled: eyes go wide and they jump back in surprise." },
  { id: "stretch", verb: "Stretch", group: "Subject", prompt: "The main character stretches both arms high overhead and yawns." },
  { id: "point", verb: "Point", group: "Subject", prompt: "The main character points off to the side of the frame, looking where they point." },
  { id: "whisper", verb: "Whisper", group: "Subject", prompt: "The main character leans to one side and whispers behind a raised hand." },
  { id: "doze", verb: "Doze off", group: "Subject", prompt: "The main character's eyelids droop and their head slowly drops as they fall asleep." },

  // World: the surroundings move.
  { id: "gust", verb: "Gust", group: "World", prompt: "A strong gust of wind sweeps through: leaves, hair, cloth and loose things blow to one side." },
  { id: "rain", verb: "Rain", group: "World", prompt: "Heavy rain starts falling, splashing on every surface." },
  { id: "snow", verb: "Snow", group: "World", prompt: "Soft snowflakes drift down through the whole scene." },
  { id: "ripple", verb: "Ripple", group: "World", prompt: "Any water in the scene ripples and glints; reflections wobble." },
  { id: "steam", verb: "Steam", group: "World", prompt: "Steam and smoke curl up from warm things in the scene and drift away." },
  { id: "flicker", verb: "Flicker", group: "World", prompt: "The lights flicker on and off unevenly, as if the power is failing." },
  { id: "sway", verb: "Sway", group: "World", prompt: "Trees, plants and hanging things sway gently in a light breeze." },
  { id: "drift", verb: "Drift", group: "World", prompt: "Clouds drift across the sky and their shadows slide over the scene." },
  { id: "scatter", verb: "Scatter", group: "World", prompt: "A flock of birds bursts up from the scene and scatters into the sky." },
  { id: "spill", verb: "Spill", group: "World", prompt: "Something tips over and spills, its contents tumbling across the ground." },
  { id: "bloom", verb: "Bloom", group: "World", prompt: "Flowers and vines grow and bloom quickly across every surface." },
  { id: "crumble", verb: "Crumble", group: "World", prompt: "The ground cracks and small pieces of the scene crumble and fall away." },

  // Time and mischief: physics bends.
  { id: "timelapse", verb: "Timelapse", group: "Time and mischief", prompt: "Timelapse: the light sweeps from day to dusk as shadows race across the scene." },
  { id: "slow-motion", verb: "Slow motion", group: "Time and mischief", prompt: "Everything moves in extreme slow motion; small particles hang in the air." },
  { id: "freeze", verb: "Freeze", group: "Time and mischief", prompt: "Everything is moving, then suddenly freezes mid-motion while the camera keeps drifting." },
  { id: "melt", verb: "Melt", group: "Time and mischief", prompt: "The whole scene goes soft and droops slowly downward like candles in the sun." },
  { id: "wobble", verb: "Wobble", group: "Time and mischief", prompt: "Everything wobbles like jelly, bouncing and settling." },
  { id: "inflate", verb: "Inflate", group: "Time and mischief", prompt: "The main character inflates like a balloon and starts to float upward." },
  { id: "shrink", verb: "Shrink", group: "Time and mischief", prompt: "The main character shrinks to a tiny size while the world stays the same." },
  { id: "glitch", verb: "Glitch", group: "Time and mischief", prompt: "The picture glitches: slices of the frame jump sideways and colours split, then snap back." },
  { id: "spin", verb: "Spin", group: "Time and mischief", prompt: "The main character spins around on the spot like a top, faster and faster." },
  { id: "levitate", verb: "Levitate", group: "Time and mischief", prompt: "Loose objects lift off the ground and float upward, turning slowly in the air." },
];

/**
 * For one soft character on a plain backdrop (a puppet, plush or felt toy): camera, character,
 * material and mischief verbs. The material verbs assume something soft and fibrous.
 */
export const CHARACTER_VERBS: Verb[] = [
  // Camera
  { id: "push-in", verb: "Push in", group: "Camera", prompt: "The camera pushes in slowly toward the character's face. The character holds still." },
  { id: "pull-out", verb: "Pull out", group: "Camera", prompt: "The camera pulls back slowly until the whole character is small in the frame." },
  { id: "pan-left", verb: "Pan left", group: "Camera", prompt: "The camera pans smoothly to the left past the character at an even speed." },
  { id: "pan-right", verb: "Pan right", group: "Camera", prompt: "The camera pans smoothly to the right past the character at an even speed." },
  { id: "tilt-up", verb: "Tilt up", group: "Camera", prompt: "The camera tilts up slowly from the character's feet to the top of its head." },
  { id: "tilt-down", verb: "Tilt down", group: "Camera", prompt: "The camera tilts down slowly from the top of the character's head to its feet." },
  { id: "orbit", verb: "Orbit", group: "Camera", prompt: "The camera orbits a half turn around the character, keeping it centered, showing its side and back." },
  { id: "crane-up", verb: "Crane up", group: "Camera", prompt: "The camera rises straight up, ending in a high angle looking down on the top of the character." },
  { id: "dolly-zoom", verb: "Dolly zoom", group: "Camera", prompt: "Dolly zoom: the character stays the same size while the backdrop seems to stretch away behind it." },
  { id: "handheld", verb: "Handheld", group: "Camera", prompt: "Handheld camera with small natural shakes and drift, as if someone is filming the character up close." },
  { id: "whip-pan", verb: "Whip pan", group: "Camera", prompt: "The camera holds, then whips fast to the right with heavy motion blur, and whips back to the character." },
  { id: "roll", verb: "Roll", group: "Camera", prompt: "The camera rolls slowly clockwise until the character is tilted at a steep angle." },

  // Character: what the character does.
  { id: "wake-up", verb: "Wake up", group: "Character", prompt: "The character slowly opens its eyes, lifts its head and looks around, as if waking up." },
  { id: "yawn", verb: "Yawn", group: "Character", prompt: "The character gives a huge, slow yawn and smacks its lips." },
  { id: "blink", verb: "Blink", group: "Character", prompt: "The character blinks twice, slowly. Everything else stays still." },
  { id: "stretch", verb: "Stretch", group: "Character", prompt: "The character stretches both arms high overhead, then lets them drop." },
  { id: "wave", verb: "Wave", group: "Character", prompt: "The character raises one hand and waves at the camera." },
  { id: "nod", verb: "Nod", group: "Character", prompt: "The character nods slowly twice, as if agreeing." },
  { id: "shake-head", verb: "Shake head", group: "Character", prompt: "The character shakes its head side to side, saying no." },
  { id: "shrug", verb: "Shrug", group: "Character", prompt: "The character shrugs, raising both shoulders and opening its hands." },
  { id: "look-around", verb: "Look around", group: "Character", prompt: "The character turns its head left, then right, curiously looking around." },
  { id: "dance", verb: "Dance", group: "Character", prompt: "The character starts dancing, bouncing to a beat and swinging its arms." },
  { id: "jump", verb: "Jump", group: "Character", prompt: "The character crouches and hops straight up, then lands with a soft bounce." },
  { id: "sneeze", verb: "Sneeze", group: "Character", prompt: "The character winds up and sneezes hard, jolting forward." },
  { id: "startle", verb: "Startle", group: "Character", prompt: "The character is startled: eyes go wide and it jumps back in surprise." },
  { id: "doze", verb: "Doze off", group: "Character", prompt: "The character's eyelids droop and its head slowly drops as it falls asleep." },
  { id: "bow", verb: "Bow", group: "Character", prompt: "The character bows politely from the waist, then straightens up." },
  { id: "walk", verb: "Walk", group: "Character", prompt: "The character walks a few steps toward the camera with a waddling gait." },

  // Material: the stuff the character is made of.
  { id: "bristle", verb: "Bristle", group: "Material", prompt: "The fibres of the character's surface bristle and stand up, then settle back down." },
  { id: "unravel", verb: "Unravel", group: "Material", prompt: "A loose thread pulls free and part of the character slowly unravels." },
  { id: "knit", verb: "Knit", group: "Material", prompt: "Soft strands weave and knit themselves together, adding a scarf around the character's neck." },
  { id: "squish", verb: "Squish", group: "Material", prompt: "The character squashes down short and wide like a soft cushion, then springs back to its full height." },
  { id: "sag", verb: "Sag", group: "Material", prompt: "The character slowly sags and slumps like a soft toy losing its stuffing." },
  { id: "shed", verb: "Shed", group: "Material", prompt: "Tiny fluffy fibres drift off the character and float in the air around it." },
  { id: "spring", verb: "Spring", group: "Material", prompt: "Any loose, springy parts of the character bounce and boing like springs." },
  { id: "glint", verb: "Glint", group: "Material", prompt: "Light sweeps across the character and shiny parts catch it with a bright glint." },
  { id: "static", verb: "Static", group: "Material", prompt: "Static electricity makes every fibre on the character stand on end, crackling." },
  { id: "stop-motion", verb: "Stop motion", group: "Material", prompt: "The character moves in choppy stop-motion steps, like a puppet animated by hand." },
  { id: "spotlight", verb: "Spotlight", group: "Material", prompt: "The light dims to a single spotlight on the character, then the spotlight drifts." },
  { id: "puff", verb: "Puff", group: "Material", prompt: "The character pats itself and a little puff of dust and fluff bursts out." },

  // Time and mischief
  { id: "slow-motion", verb: "Slow motion", group: "Time and mischief", prompt: "The character moves in extreme slow motion; loose fibres hang in the air." },
  { id: "freeze", verb: "Freeze", group: "Time and mischief", prompt: "The character is moving, then suddenly freezes mid-motion while the camera keeps drifting." },
  { id: "melt", verb: "Melt", group: "Time and mischief", prompt: "The character goes soft and droops slowly toward the ground like a candle in the sun, then pops back into shape." },
  { id: "wobble", verb: "Wobble", group: "Time and mischief", prompt: "The character wobbles like jelly, bouncing and settling." },
  { id: "inflate", verb: "Inflate", group: "Time and mischief", prompt: "The character inflates like a balloon and starts to float upward." },
  { id: "shrink", verb: "Shrink", group: "Time and mischief", prompt: "The character shrinks to a tiny size in the middle of the frame." },
  { id: "spin", verb: "Spin", group: "Time and mischief", prompt: "The character spins around on the spot like a top, faster and faster." },
  { id: "levitate", verb: "Levitate", group: "Time and mischief", prompt: "The character lifts off the ground and floats upward, turning slowly in the air." },
  { id: "glitch", verb: "Glitch", group: "Time and mischief", prompt: "The picture glitches: slices of the frame jump sideways and colours split, then snap back." },
  { id: "multiply", verb: "Multiply", group: "Time and mischief", prompt: "Copies of the character pop into view one by one beside it until there are four." },
];

export const VERB_SETS: Record<string, Verb[]> = { scene: VERBS, character: CHARACTER_VERBS };
