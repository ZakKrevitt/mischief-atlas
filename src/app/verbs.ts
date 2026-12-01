/**
 * The 50 motion verbs of the atlas. Each becomes one cell: the same start image,
 * animated with this prompt.
 *
 * Prompts describe only motion: what moves and how the camera behaves. They never
 * describe what the image already shows, so they work on any start image.
 * Edit this list, or pass your own with --verbs my-verbs.json (same shape).
 */

export const GROUPS = ["Camera", "Subject", "World", "Time and mischief"] as const;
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
  { id: "melt", verb: "Melt", group: "Time and mischief", prompt: "The whole scene slowly melts and drips downward like warm wax." },
  { id: "wobble", verb: "Wobble", group: "Time and mischief", prompt: "Everything wobbles like jelly, bouncing and settling." },
  { id: "inflate", verb: "Inflate", group: "Time and mischief", prompt: "The main character inflates like a balloon and starts to float upward." },
  { id: "shrink", verb: "Shrink", group: "Time and mischief", prompt: "The main character shrinks to a tiny size while the world stays the same." },
  { id: "glitch", verb: "Glitch", group: "Time and mischief", prompt: "The picture glitches: slices of the frame jump sideways and colours split, then snap back." },
  { id: "spin", verb: "Spin", group: "Time and mischief", prompt: "The main character spins around on the spot like a top, faster and faster." },
  { id: "levitate", verb: "Levitate", group: "Time and mischief", prompt: "Loose objects lift off the ground and float upward, turning slowly in the air." },
];
