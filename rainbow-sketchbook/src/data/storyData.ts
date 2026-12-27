/**
 * Emma's Rainbow Sketchbook — Self-Contained Story, Script, Dialogue & Sticker Data
 *
 * Pure zero-dependency TypeScript module safe to import from UI, Audio, World, and Engine code.
 * String unions match `src/types/game.ts` (`RainbowColor`, `PageId`, `ColorGiftId`) structurally.
 */

export type RainbowColor = 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet';

export type PageId = 'hub' | RainbowColor;

export type ColorGiftId = 'bounce' | 'glide' | 'glow' | 'sprout' | 'bubble' | 'zigzag';

export type NpcVisualKind =
  | 'bouncy-berry'
  | 'sunny-swirl'
  | 'doodle-beam'
  | 'leafy-loop'
  | 'splash-scribble'
  | 'zip-zoodle'
  | 'grumble-smudge';

export type NarrationTone =
  | 'warm'
  | 'playful'
  | 'excited'
  | 'gentle'
  | 'silly'
  | 'tender'
  | 'celebration'
  | 'heartfelt';

/** A single crisp read-aloud line or speech bubble with pre-reader emoji/icon tag and narration key. */
export interface StoryLine {
  readonly clipKey: string;
  readonly icon: string;
  readonly text: string;
  readonly tone: NarrationTone;
  readonly speaker?: string;
}

/** One illustrated page in the Opening or Finale picture-book spreads. */
export interface StorySpreadPage {
  readonly id: string;
  readonly pageNumber: number;
  readonly title: string;
  readonly icon: string;
  readonly illustrationAsset: string;
  readonly clipKey: string;
  readonly text: string;
  readonly tone: NarrationTone;
  readonly readAloudTip: string;
  readonly interactivePrompt?: string;
}

/** Rainbow Hub banner & narration triggered as 0..6 bands return. */
export interface HubProgressReaction {
  readonly restoredCount: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  readonly clipKey: string;
  readonly icon: string;
  readonly headline: string;
  readonly text: string;
  readonly tone: NarrationTone;
  readonly finaleReady: boolean;
}

/** Playful descriptor for one of the 6 Rainbow Color Gifts. */
export interface ColorGiftInfo {
  readonly id: ColorGiftId;
  readonly color: RainbowColor;
  readonly name: string;
  readonly icon: string;
  readonly soundWord: string;
  readonly description: string;
  readonly controlHint: string;
}

/** Full dialogue set for a biome's crayon friend. */
export interface NpcDialogueSet {
  readonly id: string;
  readonly name: string;
  readonly speciesLabel: string;
  readonly visualKind: NpcVisualKind;
  readonly color: RainbowColor;
  readonly icon: string;
  /** Canonical audio manifest cue ID for this NPC's primary greeting voice clip. */
  readonly voiceClipKey: string;
  readonly greetings: readonly StoryLine[];
  readonly hints: readonly StoryLine[];
  readonly rescued: StoryLine;
  readonly idleChirps: readonly string[];
}

/** Complete narrative package for one of the 6 Sketchbook Biomes. */
export interface BiomeStoryData {
  readonly id: RainbowColor;
  readonly chapterNumber: number;
  readonly chapterTitle: string;
  readonly biomeName: string;
  readonly subtitle: string;
  readonly icon: string;
  readonly backdropAsset: string;
  /** Canonical audio manifest cue ID for the combined 2-line chapter intro read-aloud. */
  readonly introAudioClipKey: string;
  readonly introSpread: readonly [StoryLine, StoryLine];
  readonly gift: ColorGiftInfo;
  readonly npc: NpcDialogueSet;
  readonly colorRestoredLine: StoryLine;
  readonly whisperNotes: readonly StoryLine[];
}

/** One of 12 collectible Keepsake Stickers (2 per biome). */
export interface KeepsakeSticker {
  readonly id: string;
  readonly biome: RainbowColor;
  readonly indexInBiome: 1 | 2;
  readonly title: string;
  readonly icon: string;
  readonly motif: string;
  readonly rhymeLines: readonly [string, string];
  readonly caption: string;
  readonly clipKey: string;
}

/** Flat narration clip entry for AudioEngine / NarrationVoice lookup. */
export interface NarrationClipEntry {
  readonly clipKey: string;
  readonly text: string;
  readonly tone: NarrationTone;
  readonly icon: string;
  readonly speaker?: string;
}

export const RAINBOW_COLOR_ORDER: readonly RainbowColor[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'blue',
  'violet',
] as const;

export const HERO_PROFILE = {
  name: 'Wigglebean',
  title: 'Eighteen-Legged Crayon Explorer',
  icon: '🐾🩷',
  originalArtAsset: '/rainbow-sketchbook/assets/art/emma-original-creature.jpg',
  traits: [
    'Cozy bubblegum-pink crayon outline & pointed cat ears',
    'Three bouncy charcoal-black hair tufts',
    'Wide joyful eyes & sweet wavy smile',
    'Scribbled blueberry-indigo tummy & emerald belly sprout',
    'Eighteen wiggly tickle-ready indigo-and-pink legs',
  ],
  giggleExclamations: [
    'Wiggle-whoosh!',
    'Scritch-scratch-hee!',
    'Boing-a-loo!',
    'Pitter-patter-yay!',
    'Tickle-tummy!',
  ],
  voiceClipKeys: {
    giggle1: 'wigglebean-giggle-1',
    giggle2: 'wigglebean-giggle-2',
    yay: 'wigglebean-yay',
  },
} as const;

export const TITLE_NARRATION_LINE: StoryLine = {
  clipKey: 'narration-title',
  icon: '🖍️🌈',
  tone: 'warm',
  text: "Welcome to Emma's Rainbow Sketchbook! A living crayon adventure starring Wigglebean!",
};

export const GRUMBLE_SMUDGE_PROFILE = {
  id: 'grumble-smudge',
  name: 'Grumble-Smudge',
  visualKind: 'grumble-smudge' as NpcVisualKind,
  iconBefore: '🌧️🤎',
  iconAfter: '🤗🤎',
  sneezeWord: 'AAA-SMUDGE!',
  voiceClipKeys: {
    sneeze: 'smudge-sneeze',
    grumble: 'smudge-grumble',
    happyHug: 'smudge-happy-hug',
  },
  shyLines: [
    {
      clipKey: 'smudge-grumble',
      icon: '🌧️🤎',
      speaker: 'Grumble-Smudge',
      tone: 'tender',
      text: "Sniffle... I didn't mean to sneeze the colors away. Messy dark smudges ruin bright rainbows...",
    },
    {
      clipKey: 'smudge_shy_2',
      icon: '👀🤎',
      speaker: 'Grumble-Smudge',
      tone: 'gentle',
      text: "Wait—you're bringing ALL those wiggly legs over here? For... a hug?",
    },
  ] as readonly StoryLine[],
  happyLines: [
    {
      clipKey: 'smudge-happy-hug',
      icon: '🤗🌈',
      speaker: 'Grumble-Smudge',
      tone: 'celebration',
      text: "Hee-hee-snort! Eighteen tickly legs! Even cocoa-plum belongs in Emma's rainbow!",
    },
    {
      clipKey: 'smudge_happy_2',
      icon: '💖🤎',
      speaker: 'Grumble-Smudge',
      tone: 'heartfelt',
      text: 'Whenever you want another giant tickle-hug, just come say hi under the arch!',
    },
  ] as readonly StoryLine[],
} as const;

/** Opening 3-page illustrated picture-book spread. */
export const OPENING_SPREADS: readonly StorySpreadPage[] = [
  {
    id: 'opening-1',
    pageNumber: 1,
    title: 'Once Upon a Crayon Page...',
    icon: '🖍️🌈',
    illustrationAsset: '/rainbow-sketchbook/assets/art/title-cover.png',
    clipKey: 'narration-opening-1',
    tone: 'warm',
    text: "Deep inside Emma's sketchbook lived Wigglebean—eighteen wiggly legs, three bouncy tufts, and a heart full of crayon magic! Above the warm paper hills shone a glorious rainbow, scritch-scratched bright from red to violet.",
    readAloudTip: 'Tap your fingers on the table together for Wigglebean’s eighteen wiggly legs!',
  },
  {
    id: 'opening-2',
    pageNumber: 2,
    title: 'A Very Grumpy Sneeze',
    icon: '💨🤎',
    illustrationAsset: '/rainbow-sketchbook/assets/art/story-opening.png',
    clipKey: 'narration-opening-2',
    tone: 'playful',
    text: 'Only one messy cloud hid on the rainbow\'s edge: the Grumble-Smudge, who worried dark cocoa-plum didn\'t belong. One lonely sniffle turned into a wobbling... "AAA-SMUDGE!"—and WHOOSH! All six rainbow colors tumbled off the page!',
    readAloudTip: 'Pause right before "AAA-SMUDGE!" so Emma can shout it loud!',
  },
  {
    id: 'opening-3',
    pageNumber: 3,
    title: 'Eighteen Legs to the Rescue!',
    icon: '🐾✨',
    illustrationAsset: '/rainbow-sketchbook/assets/art/bg-hub.png',
    clipKey: 'narration-opening-3',
    tone: 'excited',
    text: 'Wigglebean\'s little green belly sprout gave a brave wiggle-whoosh! "Don\'t worry, rainbow—eighteen fast feet can find every color and bring our smudgy friend home!"',
    readAloudTip: 'Let’s wiggle right into Emma’s Rainbow Hub!',
    interactivePrompt: '🌈 Tap to step into the Sketchbook!',
  },
] as const;

export const HUB_WELCOME_LINE: StoryLine = {
  clipKey: 'hub_welcome',
  icon: '📖🌈',
  tone: 'warm',
  text: "Welcome to Emma's Rainbow Sketchbook! Hop into any glowing arch to paint a page awake!",
};

export const HUB_POST_FINALE_LINE: StoryLine = {
  clipKey: 'hub_post_finale',
  icon: '💖🌈',
  tone: 'heartfelt',
  text: 'Our whole rainbow—cocoa-plum smudge and all—shines forever! Jump into any page to play, paint, or hunt for shiny stickers!',
};

/** Progressive Rainbow Hub reactions indexed by number of restored colors (0..6). */
export const HUB_PROGRESS_REACTIONS: readonly HubProgressReaction[] = [
  {
    restoredCount: 0,
    clipKey: 'hub_progress_0',
    icon: '🤍🖍️',
    headline: 'A Sleepy Rainbow',
    text: 'Ooh, our rainbow looks sleepy and gray! Wiggle-hop through any crayon arch to wake up a color!',
    tone: 'gentle',
    finaleReady: false,
  },
  {
    restoredCount: 1,
    clipKey: 'hub_progress_1',
    icon: '✨🌈',
    headline: 'First Band Singing!',
    text: 'Hooray—the very first crayon band is singing again! Look how warm the sketchbook feels already!',
    tone: 'excited',
    finaleReady: false,
  },
  {
    restoredCount: 2,
    clipKey: 'hub_progress_2',
    icon: '🎵🖍️',
    headline: 'Two Bright Bands!',
    text: "Two bright bands humming together! Wigglebean's purple tummy is practically dancing!",
    tone: 'playful',
    finaleReady: false,
  },
  {
    restoredCount: 3,
    clipKey: 'hub_progress_3',
    icon: '🌟🐾',
    headline: 'Halfway Rainbow!',
    text: 'Halfway to a full rainbow! Even the paper hills are tapping their toes to the music!',
    tone: 'excited',
    finaleReady: false,
  },
  {
    restoredCount: 4,
    clipKey: 'hub_progress_4',
    icon: '🎉🌈',
    headline: 'Four Glowing Colors!',
    text: 'Four glowing colors—scritch-scratch spectacular! Only two more sketchbook pages left to brighten!',
    tone: 'celebration',
    finaleReady: false,
  },
  {
    restoredCount: 5,
    clipKey: 'hub_progress_5',
    icon: '💫💖',
    headline: 'Almost Whole!',
    text: 'Five shimmering bands lighting up the sky! Just one last color hiding before the whole rainbow beams!',
    tone: 'excited',
    finaleReady: false,
  },
  {
    restoredCount: 6,
    clipKey: 'hub_progress_6',
    icon: '🌈🤗',
    headline: 'All Six Colors Home!',
    text: 'ALL SIX COLORS ARE HOME! Wait... hear that tiny sniffle behind the rainbow? Come give our Grumble-Smudge a big Wigglebean hug!',
    tone: 'celebration',
    finaleReady: true,
  },
] as const;

/** All 6 Sketchbook Biomes with intros, gifts, NPC dialogue, celebrations, and environmental whispers. */
export const BIOME_STORIES: Readonly<Record<RainbowColor, BiomeStoryData>> = {
  red: {
    id: 'red',
    chapterNumber: 1,
    chapterTitle: 'Chapter 1: Ember Bounce Meadow',
    biomeName: 'Ember Bounce Meadow',
    subtitle: 'Where berry-red poppies go boing-a-loo!',
    icon: '🍓🔴',
    backdropAsset: '/rainbow-sketchbook/assets/art/bg-red.png',
    introAudioClipKey: 'narration-biome-red',
    introSpread: [
      {
        clipKey: 'biome_red_intro_1',
        icon: '🍓🔴',
        tone: 'warm',
        text: "Welcome to Ember Bounce Meadow, where the red core of Emma's rainbow used to glow warm as a cozy blanket!",
      },
      {
        clipKey: 'biome_red_intro_2',
        icon: '🌺✨',
        tone: 'playful',
        text: "Without its crimson spark, the bouncy poppies went flat—let's paint them pop-pop-popping again!",
      },
    ],
    gift: {
      id: 'bounce',
      color: 'red',
      name: 'Ember Bounce',
      icon: '🦘🔴',
      soundWord: 'Boing-a-loo!',
      description: 'Boing-a-loo! Wigglebean springs super high off crimson crayon trampolines and poppy caps!',
      controlHint: 'Jump on painted red poppies for a giant berry bounce!',
    },
    npc: {
      id: 'bouncy-berry',
      name: 'Bouncy Berry',
      speciesLabel: 'Fiery Red Crayon Beetle-Puff',
      visualKind: 'bouncy-berry',
      color: 'red',
      icon: '🐞🔴',
      voiceClipKey: 'npc-red',
      greetings: [
        {
          clipKey: 'npc-red',
          icon: '🐞🔴',
          speaker: 'Bouncy Berry',
          tone: 'excited',
          text: "Boing-boing, hiya! I'm Bouncy Berry—the bounciest beetle in the whole sketchbook!",
        },
        {
          clipKey: 'npc_red_greet_2',
          icon: '🌺✨',
          speaker: 'Bouncy Berry',
          tone: 'playful',
          text: 'That big sneeze flattened our red meadow! Tap Paint near sleepy poppies to make them spring back!',
        },
      ],
      hints: [
        {
          clipKey: 'npc_red_hint_1',
          icon: '⬆️🍓',
          speaker: 'Bouncy Berry',
          tone: 'gentle',
          text: 'Jump on a painted red poppy—boing-a-loo right up to the high berry ledge!',
        },
        {
          clipKey: 'npc_red_hint_2',
          icon: '💎🔴',
          speaker: 'Bouncy Berry',
          tone: 'excited',
          text: 'Spot that glowing Red Rainbow Shard? Bounce up the crimson hill-steps to catch it!',
        },
      ],
      rescued: {
        clipKey: 'npc_red_rescued',
        icon: '🎉🐞',
        speaker: 'Bouncy Berry',
        tone: 'celebration',
        text: 'BOING-A-LOO! You woke up every poppy—my antennae are doing happy somersaults!',
      },
      idleChirps: ['Boing-boing!', 'Pop-a-poppy!', 'Berry nice!'],
    },
    colorRestoredLine: {
      clipKey: 'narration-restore-red',
      icon: '🔴🎆',
      tone: 'celebration',
      text: "POP-WHOOSH! Blazing Berry-Red rushes back to Emma's Rainbow—warm, cozy, and full of bounce!",
    },
    whisperNotes: [
      {
        clipKey: 'whisper_red_1',
        icon: '🌺',
        tone: 'silly',
        text: "Poppy whispers: 'Tickle me with crayon paint and I'll launch you to the clouds!'",
      },
      {
        clipKey: 'whisper_red_2',
        icon: '🐞',
        tone: 'playful',
        text: "Tiny red scribbles: 'Boing once for fun, boing twice for giggles!'",
      },
      {
        clipKey: 'whisper_red_3',
        icon: '❤️',
        tone: 'warm',
        text: "Warm hearth-stone note: 'Right here lives the cozy red heart of the rainbow!'",
      },
      {
        clipKey: 'whisper_red_4',
        icon: '🐾',
        tone: 'gentle',
        text: 'Eighteen little footprints lead straight up the berry hill!',
      },
    ],
  },

  orange: {
    id: 'orange',
    chapterNumber: 2,
    chapterTitle: 'Chapter 2: Spiral-Sun Canyon',
    biomeName: 'Spiral-Sun Canyon',
    subtitle: 'Where the dizzy spiral sun twirls on the breeze!',
    icon: '🌀🟠',
    backdropAsset: '/rainbow-sketchbook/assets/art/bg-orange.png',
    introAudioClipKey: 'narration-biome-orange',
    introSpread: [
      {
        clipKey: 'biome_orange_intro_1',
        icon: '🌀🟠',
        tone: 'warm',
        text: "Up through terracotta arches lies Spiral-Sun Canyon, where Emma's swirling orange sun spins golden breezes!",
      },
      {
        clipKey: 'biome_orange_intro_2',
        icon: '🌬️☀️',
        tone: 'playful',
        text: 'The canyon winds went hush-a-shush—time to twirl-a-whirl the warm apricot sky awake!',
      },
    ],
    gift: {
      id: 'glide',
      color: 'orange',
      name: 'Sun-Swirl Glide',
      icon: '🌬️🌀',
      soundWord: 'Twirl-a-whirl!',
      description: 'Twirl-a-whirl! Wigglebean spins all eighteen legs like a cozy pinwheel to float gently across wide breezes!',
      controlHint: 'Hold Jump in the air to flutter-glide across warm canyon winds!',
    },
    npc: {
      id: 'sunny-swirl',
      name: 'Sunny Swirl',
      speciesLabel: "Emma's Dizzy Terracotta Spiral Sun",
      visualKind: 'sunny-swirl',
      color: 'orange',
      icon: '☀️🌀',
      voiceClipKey: 'npc-orange',
      greetings: [
        {
          clipKey: 'npc-orange',
          icon: '☀️🌀',
          speaker: 'Sunny Swirl',
          tone: 'silly',
          text: "Whoa-a-whoooa, hello! I'm Sunny Swirl—I spun so fast in the sneeze I got dizzy-whizzy!",
        },
        {
          clipKey: 'npc_orange_greet_2',
          icon: '🌬️🟠',
          speaker: 'Sunny Swirl',
          tone: 'playful',
          text: 'Paint my sleepy pinwheels to stir up warm terracotta breezes across the canyon!',
        },
      ],
      hints: [
        {
          clipKey: 'npc_orange_hint_1',
          icon: '🪁☀️',
          speaker: 'Sunny Swirl',
          tone: 'gentle',
          text: 'Hold Jump in mid-air to spin your eighteen legs and glide like a dandelion seed!',
        },
        {
          clipKey: 'npc_orange_hint_2',
          icon: '✨🟠',
          speaker: 'Sunny Swirl',
          tone: 'excited',
          text: 'Ride the swirling apricot wind tunnel right up to the Orange Rainbow Shard!',
        },
      ],
      rescued: {
        clipKey: 'npc_orange_rescued',
        icon: '😄🌀',
        speaker: 'Sunny Swirl',
        tone: 'celebration',
        text: 'Wheee-hee! My terracotta spirals are beaming again—even my two yellow legs are dancing!',
      },
      idleChirps: ['Twirl-a-whirl!', 'Dizzy-sunny!', 'Wheee-breeze!'],
    },
    colorRestoredLine: {
      clipKey: 'narration-restore-orange',
      icon: '🟠☀️',
      tone: 'celebration',
      text: "SWIRL-A-SHINE! Golden Terracotta-Orange twirls home to Emma's Rainbow like sunshine in a hug!",
    },
    whisperNotes: [
      {
        clipKey: 'whisper_orange_1',
        icon: '🌀',
        tone: 'silly',
        text: "Spiral doodle hums: 'Round and round and round we go—dizzy makes the warm wind blow!'",
      },
      {
        clipKey: 'whisper_orange_2',
        icon: '🏜️',
        tone: 'playful',
        text: "Canyon arch giggles: 'Wigglebean's feet tickle my terracotta tummy!'",
      },
      {
        clipKey: 'whisper_orange_3',
        icon: '🌬️',
        tone: 'gentle',
        text: "Breeze chime whispers: 'Float slow, float sweet, let the warm air lift your feet!'",
      },
      {
        clipKey: 'whisper_orange_4',
        icon: '🍊',
        tone: 'warm',
        text: 'Smells like toasted apricots and brand-new orange crayons!',
      },
    ],
  },

  yellow: {
    id: 'yellow',
    chapterNumber: 3,
    chapterTitle: 'Chapter 3: Giggle-Cloud Peaks',
    biomeName: 'Giggle-Cloud Peaks',
    subtitle: 'Where shy star-kites hide secret invisible ink!',
    icon: '⭐💛',
    backdropAsset: '/rainbow-sketchbook/assets/art/bg-yellow.png',
    introAudioClipKey: 'narration-biome-yellow',
    introSpread: [
      {
        clipKey: 'biome_yellow_intro_1',
        icon: '⭐💛',
        tone: 'warm',
        text: 'High above the paper folds float Giggle-Cloud Peaks, pillowy with buttercup sunbeams and secret lemon-ink doodles!',
      },
      {
        clipKey: 'biome_yellow_intro_2',
        icon: '☁️✨',
        tone: 'playful',
        text: "When the yellow starlight scattered, the clouds forgot how to giggle—let's glow them bright!",
      },
    ],
    gift: {
      id: 'glow',
      color: 'yellow',
      name: 'Tickle-Glow',
      icon: '✨💛',
      soundWord: 'Glimmer-giggle!',
      description: "Glimmer-giggle! Wigglebean's tummy beams warm golden starlight, revealing secret invisible-ink bridges and giggling stars!",
      controlHint: 'Tap Giggle or Paint near twinkling air to light up invisible lemon-ink paths!',
    },
    npc: {
      id: 'doodle-beam',
      name: 'Doodle-Beam',
      speciesLabel: 'Giggly Buttercup Kite-Star',
      visualKind: 'doodle-beam',
      color: 'yellow',
      icon: '🪁⭐',
      voiceClipKey: 'npc-yellow',
      greetings: [
        {
          clipKey: 'npc-yellow',
          icon: '🪁⭐',
          speaker: 'Doodle-Beam',
          tone: 'silly',
          text: "Tee-hee-twinkle! I'm Doodle-Beam, the giggly kite-star who loves hide-and-seek!",
        },
        {
          clipKey: 'npc_yellow_greet_2',
          icon: '🔦💛',
          speaker: 'Doodle-Beam',
          tone: 'playful',
          text: 'Half our cloud-bridges turned into sneaky lemon invisible ink—use Tickle-Glow to make them shine!',
        },
      ],
      hints: [
        {
          clipKey: 'npc_yellow_hint_1',
          icon: '🌟🎶',
          speaker: 'Doodle-Beam',
          tone: 'gentle',
          text: 'Tap Giggle or Paint near twinkling air—secret star-steps will pop right out!',
        },
        {
          clipKey: 'npc_yellow_hint_2',
          icon: '☁️💛',
          speaker: 'Doodle-Beam',
          tone: 'excited',
          text: 'Follow the fluttering kite-ribbons up the fluffiest cloud to find the Yellow Shard!',
        },
      ],
      rescued: {
        clipKey: 'npc_yellow_rescued',
        icon: '🌟😄',
        speaker: 'Doodle-Beam',
        tone: 'celebration',
        text: 'Glimmer-giggle-hurray! The whole sky is twinkling like a jar of happy fireflies!',
      },
      idleChirps: ['Tee-hee-star!', 'Twinkle-pop!', 'Peek-a-glow!'],
    },
    colorRestoredLine: {
      clipKey: 'narration-restore-yellow',
      icon: '💛🌟',
      tone: 'celebration',
      text: "TWINKLE-ZING! Buttercup-Yellow bursts back onto Emma's Rainbow with a shower of sunny giggles!",
    },
    whisperNotes: [
      {
        clipKey: 'whisper_yellow_1',
        icon: '☁️',
        tone: 'silly',
        text: "Fluffy cloud chuckles: 'Hee-hee! Eighteen wiggly legs tickle my tummy!'",
      },
      {
        clipKey: 'whisper_yellow_2',
        icon: '✨',
        tone: 'gentle',
        text: "Secret ink note: 'Shhh—only glowing friends can spot the hidden star-path!'",
      },
      {
        clipKey: 'whisper_yellow_3',
        icon: '🪁',
        tone: 'playful',
        text: "Paper kite flutters: 'Wind up high, ribbon tail—catch a giggle, catch a gale!'",
      },
      {
        clipKey: 'whisper_yellow_4',
        icon: '🍋',
        tone: 'warm',
        text: 'A tiny scribbled sunbeam winks right at you!',
      },
    ],
  },

  green: {
    id: 'green',
    chapterNumber: 4,
    chapterTitle: 'Chapter 4: Belly-Sprout Jungle',
    biomeName: 'Belly-Sprout Jungle',
    subtitle: 'Where sleepy emerald seeds sprout into curly bridges!',
    icon: '🌱💚',
    backdropAsset: '/rainbow-sketchbook/assets/art/bg-green.png',
    introAudioClipKey: 'narration-biome-green',
    introSpread: [
      {
        clipKey: 'biome_green_intro_1',
        icon: '🌱💚',
        tone: 'warm',
        text: "Tucked inside a leafy sketchbook fold grows Belly-Sprout Jungle—the very garden where Wigglebean's green belly sprout began!",
      },
      {
        clipKey: 'biome_green_intro_2',
        icon: '🌿✨',
        tone: 'gentle',
        text: "All the curling crayon vines rolled up for a nap—let's hum them awake and grow!",
      },
    ],
    gift: {
      id: 'sprout',
      color: 'green',
      name: 'Sprout-Bridge',
      icon: '🌿💚',
      soundWord: 'Sprout-a-pop!',
      description: "Sprout-a-pop! Wigglebean's green belly sprout blooms curling emerald vine-bridges across leafy gaps!",
      controlHint: 'Tap Paint near green seed-buds to grow curly vine-bridges!',
    },
    npc: {
      id: 'leafy-loop',
      name: 'Leafy Loop',
      speciesLabel: 'Shy Emerald Belly-Sprout Frog',
      visualKind: 'leafy-loop',
      color: 'green',
      icon: '🐸🌱',
      voiceClipKey: 'npc-green',
      greetings: [
        {
          clipKey: 'npc-green',
          icon: '🐸🌱',
          speaker: 'Leafy Loop',
          tone: 'gentle',
          text: "Ribbit-rustle... oh! Hello, cousin Wigglebean! I'm Leafy Loop, from the belly-sprout bush!",
        },
        {
          clipKey: 'npc_green_greet_2',
          icon: '🌿💚',
          speaker: 'Leafy Loop',
          tone: 'playful',
          text: 'Our emerald vines curled up shy when the Grumble-Smudge sneezed—paint the little green seed-buds!',
        },
      ],
      hints: [
        {
          clipKey: 'npc_green_hint_1',
          icon: '🌉🌿',
          speaker: 'Leafy Loop',
          tone: 'gentle',
          text: 'Stand near a glowing green seed-bud and tap Paint to pop out a curly vine-bridge!',
        },
        {
          clipKey: 'npc_green_hint_2',
          icon: '💎💚',
          speaker: 'Leafy Loop',
          tone: 'excited',
          text: 'Climb the leafy loops right up to the treetop canopy where the Green Shard naps!',
        },
      ],
      rescued: {
        clipKey: 'npc_green_rescued',
        icon: '🐸🎉',
        speaker: 'Leafy Loop',
        tone: 'celebration',
        text: 'Ribbit-hurray! Look at all those curly green sprouts—my shyness bloomed right into a grin!',
      },
      idleChirps: ['Ribbit-sprout!', 'Leaf-a-loop!', 'Boop-green!'],
    },
    colorRestoredLine: {
      clipKey: 'narration-restore-green',
      icon: '💚🌿',
      tone: 'celebration',
      text: "SPROUT-A-BLOOM! Lush Emerald-Green curls joyfully home across Emma's Rainbow!",
    },
    whisperNotes: [
      {
        clipKey: 'whisper_green_1',
        icon: '🌱',
        tone: 'silly',
        text: "Baby sprout yawns: 'Water me with a giggle and I'll grow ten feet tall!'",
      },
      {
        clipKey: 'whisper_green_2',
        icon: '🐸',
        tone: 'warm',
        text: "Dewdrop note: 'Wigglebean's green belly sprout is doing a tiny happy wiggle!'",
      },
      {
        clipKey: 'whisper_green_3',
        icon: '🍃',
        tone: 'gentle',
        text: "Crayon leaf whispers: 'Climb any bumpy vine—eighteen sticky feet never slip!'",
      },
      {
        clipKey: 'whisper_green_4',
        icon: '🌿',
        tone: 'playful',
        text: 'A chorus of tiny clover doodles claps its leaves for you!',
      },
    ],
  },

  blue: {
    id: 'blue',
    chapterNumber: 5,
    chapterTitle: 'Chapter 5: Puddle-Ripple Lagoon',
    biomeName: 'Puddle-Ripple Lagoon',
    subtitle: 'Where sky-blue bubbles drift like daydream balloons!',
    icon: '🫧💙',
    backdropAsset: '/rainbow-sketchbook/assets/art/bg-blue.png',
    introAudioClipKey: 'narration-biome-blue',
    introSpread: [
      {
        clipKey: 'biome_blue_intro_1',
        icon: '🫧💙',
        tone: 'warm',
        text: 'Down where cool blue crayon strokes ripple like rain-puddles lies Puddle-Ripple Lagoon!',
      },
      {
        clipKey: 'biome_blue_intro_2',
        icon: '🌊✨',
        tone: 'gentle',
        text: "The waterfall slowed to a sleepy drip-drop—let's blow shiny bubbles to lift the lagoon!",
      },
    ],
    gift: {
      id: 'bubble',
      color: 'blue',
      name: 'Bubble-Float',
      icon: '🫧🩵',
      soundWord: 'Bloop-a-bubble!',
      description: 'Bloop-a-bubble! Wigglebean pops inside a shimmery sky-blue soap bubble to drift softly up waterfalls!',
      controlHint: 'Step into bubble-geysers or tap Gift to float up inside a giant soap bubble!',
    },
    npc: {
      id: 'splash-scribble',
      name: 'Splash-Scribble',
      speciesLabel: 'Sleepy Sky-Blue Whale-Cloud',
      visualKind: 'splash-scribble',
      color: 'blue',
      icon: '🐋🫧',
      voiceClipKey: 'npc-blue',
      greetings: [
        {
          clipKey: 'npc-blue',
          icon: '🐋🫧',
          speaker: 'Splash-Scribble',
          tone: 'gentle',
          text: "Bloop-yawn... hello, little friend! I'm Splash-Scribble, the daydreaming whale-cloud!",
        },
        {
          clipKey: 'npc_blue_greet_2',
          icon: '🌊💙',
          speaker: 'Splash-Scribble',
          tone: 'playful',
          text: 'My ripple-puddles lost their sparkle—wake the bubble-geysers to float right up my spout!',
        },
      ],
      hints: [
        {
          clipKey: 'npc_blue_hint_1',
          icon: '🫧⬆️',
          speaker: 'Splash-Scribble',
          tone: 'gentle',
          text: 'Hop into a shimmering bubble-geyser—bloop-a-bloop, up you drift like a soap balloon!',
        },
        {
          clipKey: 'npc_blue_hint_2',
          icon: '✨💙',
          speaker: 'Splash-Scribble',
          tone: 'excited',
          text: 'Float past the rippling crayon waterfall to scoop up the Blue Rainbow Shard!',
        },
      ],
      rescued: {
        clipKey: 'npc_blue_rescued',
        icon: '🐋🎵',
        speaker: 'Splash-Scribble',
        tone: 'celebration',
        text: 'Splish-a-splash, wonderful! Listen to my lagoon hum its cozy lullaby again!',
      },
      idleChirps: ['Bloop-bloop!', 'Splish-yawn!', 'Bubble-boop!'],
    },
    colorRestoredLine: {
      clipKey: 'narration-restore-blue',
      icon: '💙🌊',
      tone: 'celebration',
      text: "SPLISH-SHIMMER! Cool Cerulean-Blue flows smoothly back into Emma's Rainbow like a happy rain song!",
    },
    whisperNotes: [
      {
        clipKey: 'whisper_blue_1',
        icon: '🫧',
        tone: 'silly',
        text: "Soap bubble sings: 'Pop me gently and I'll tickle your nose with rainbow mist!'",
      },
      {
        clipKey: 'whisper_blue_2',
        icon: '🌧️',
        tone: 'playful',
        text: "Puddle ripples: 'Splish, splosh, pitter-plop—jumping in puddles should never stop!'",
      },
      {
        clipKey: 'whisper_blue_3',
        icon: '🐋',
        tone: 'gentle',
        text: 'Whale-cloud hums a cozy, bubbly lullaby while tiny fish doodles swim by!',
      },
      {
        clipKey: 'whisper_blue_4',
        icon: '💧',
        tone: 'warm',
        text: "A shiny crayon droplet reflects Wigglebean's big wavy smile!",
      },
    ],
  },

  violet: {
    id: 'violet',
    chapterNumber: 6,
    chapterTitle: 'Chapter 6: Zigzag Aurora Arch',
    biomeName: 'Zigzag Aurora Arch',
    subtitle: 'Where pink-and-violet lightning ribbons dance across the sky!',
    icon: '⚡💜',
    backdropAsset: '/rainbow-sketchbook/assets/art/bg-violet.png',
    introAudioClipKey: 'narration-biome-violet',
    introSpread: [
      {
        clipKey: 'biome_violet_intro_1',
        icon: '⚡💜',
        tone: 'warm',
        text: "At the crown of Emma's sketchbook stretches Zigzag Aurora Arch—woven from swirling pink zigzags and deep indigo stars!",
      },
      {
        clipKey: 'biome_violet_intro_2',
        icon: '🎀✨',
        tone: 'excited',
        text: "The sky-ribbons tangled in the dark—let's zip-zoodle-zing them glowing across the twilight!",
      },
    ],
    gift: {
      id: 'zigzag',
      color: 'violet',
      name: 'Zigzag Ribbon-Zip',
      icon: '⚡🩷',
      soundWord: 'Zip-zoodle-zing!',
      description: 'Zip-zoodle-zing! Wigglebean surfs glowing pink-and-violet zigzag ribbons at sparkly lightning speed!',
      controlHint: 'Hop onto painted pink zigzag rails to surf through the starry sky!',
    },
    npc: {
      id: 'zip-zoodle',
      name: 'Zip-Zoodle',
      speciesLabel: 'Ribbon-Dancing Pink & Violet Lightning-Cat',
      visualKind: 'zip-zoodle',
      color: 'violet',
      icon: '🐱⚡',
      voiceClipKey: 'npc-violet',
      greetings: [
        {
          clipKey: 'npc-violet',
          icon: '🐱⚡',
          speaker: 'Zip-Zoodle',
          tone: 'excited',
          text: "Purr-zap! Look at those cute cat ears—twinsies! I'm Zip-Zoodle, ribbon-dancer of the Aurora!",
        },
        {
          clipKey: 'npc_violet_greet_2',
          icon: '🎀💜',
          speaker: 'Zip-Zoodle',
          tone: 'playful',
          text: 'Paint the faded zigzag rails so we can surf all the way to the Violet Star-Crown!',
        },
      ],
      hints: [
        {
          clipKey: 'npc_violet_hint_1',
          icon: '⚡🩷',
          speaker: 'Zip-Zoodle',
          tone: 'gentle',
          text: 'Hop onto a painted pink zigzag ribbon and tap Gift or Paint to zip-zoodle-zing across!',
        },
        {
          clipKey: 'npc_violet_hint_2',
          icon: '👑💜',
          speaker: 'Zip-Zoodle',
          tone: 'excited',
          text: 'Ride the grand outer indigo arch to reach the final Violet Rainbow Shard!',
        },
      ],
      rescued: {
        clipKey: 'npc_violet_rescued',
        icon: '🐱🎉',
        speaker: 'Zip-Zoodle',
        tone: 'celebration',
        text: 'Mrow-velous! That zigzag dance lit up the whole sketchbook from corner to corner!',
      },
      idleChirps: ['Purr-zap!', 'Zig-zag-zing!', 'Mrow-sparkle!'],
    },
    colorRestoredLine: {
      clipKey: 'narration-restore-violet',
      icon: '💜⚡',
      tone: 'celebration',
      text: "ZIGZAG-ZING! Shimmering Indigo-Violet crowns Emma's Rainbow in dazzling pink-and-purple starlight!",
    },
    whisperNotes: [
      {
        clipKey: 'whisper_violet_1',
        icon: '⚡',
        tone: 'silly',
        text: "Pink zigzag crackles: 'Zig! Zag! Zoom! Faster than a giggling broom!'",
      },
      {
        clipKey: 'whisper_violet_2',
        icon: '🐱',
        tone: 'warm',
        text: "Aurora whisper: 'Wigglebean's scribbled indigo tummy matches the night sky!'",
      },
      {
        clipKey: 'whisper_violet_3',
        icon: '🌌',
        tone: 'playful',
        text: "Starry loop-de-loop: 'Emma drew these wild sky swirls just for dancing on!'",
      },
      {
        clipKey: 'whisper_violet_4',
        icon: '💜',
        tone: 'silly',
        text: 'All three black hair tufts stand straight up with sparkly crayon static!',
      },
    ],
  },
} as const;

/** Grand Finale 3-moment picture-book spread. */
export const FINALE_SPREADS: readonly StorySpreadPage[] = [
  {
    id: 'finale-1',
    pageNumber: 1,
    title: 'A Sniffle Behind the Rainbow',
    icon: '🌧️🤎',
    illustrationAsset: '/rainbow-sketchbook/assets/art/story-opening.png',
    clipKey: 'narration-finale-1',
    tone: 'tender',
    text: 'All six colors blazed across the sky—yet tucked behind the terracotta hill sat a tiny, trembling cocoa-plum cloud. "I\'m sorry I sneezed your rainbow away," whispered the Grumble-Smudge. "Messy dark colors never belong in pretty pictures..."',
    readAloudTip: 'Speak softly for the shy little Grumble-Smudge!',
    interactivePrompt: '🤗 Tap HUG to wrap all 18 legs around Grumble-Smudge!',
  },
  {
    id: 'finale-2',
    pageNumber: 2,
    title: 'The 18-Legged Tickle-Hug',
    icon: '🤗🌈',
    illustrationAsset: '/rainbow-sketchbook/assets/art/story-finale-hug.png',
    clipKey: 'narration-finale-2',
    tone: 'celebration',
    text: 'Wigglebean didn\'t scold—Wigglebean pitter-pattered close and wrapped ALL eighteen wiggly legs in the World\'s Biggest Tickle-Hug! "Silly smudge!" giggled Wigglebean. "Without messy cocoa-plum and midnight curls, how could the bright colors shine so brave?"',
    readAloudTip: 'Pause right here to give Emma a giant real-life tickle-hug!',
    interactivePrompt: '✨ Turn the page to see Emma’s Masterpiece!',
  },
  {
    id: 'finale-3',
    pageNumber: 3,
    title: 'For Emma, Maker of Rainbows',
    icon: '💖🖍️',
    illustrationAsset: '/rainbow-sketchbook/assets/art/emma-original-rainbow.jpg',
    clipKey: 'narration-finale-3',
    tone: 'heartfelt',
    text: "The Grumble-Smudge blushed rosy-warm and nestled proudly right back onto the rainbow's side—making Emma's masterpiece whole again! Every bold scribble, every wiggly leg, and every wild color belongs here—because this whole magical world was drawn by Emma!",
    readAloudTip: 'Read slowly and admire Emma’s real crayon rainbow together!',
    interactivePrompt: '🎨 Keep Exploring & Painting!',
  },
] as const;

export const EMMA_DEDICATION: StoryLine = {
  clipKey: 'emma_dedication',
  icon: '🌟👧🖍️',
  tone: 'heartfelt',
  text: 'Made with love for Emma—may your crayons stay fearless, your rainbows stay wonderfully messy, and your hugs always feel eighteen-legs big.',
};

/** All 12 Collectible Keepsake Stickers (2 hidden in each biome). */
export const KEEPSAKE_STICKERS: readonly KeepsakeSticker[] = [
  {
    id: 'sticker-red-1',
    biome: 'red',
    indexInBiome: 1,
    title: 'Boing-a-Loo Poppy',
    icon: '🌺',
    motif: 'crimson-poppy',
    rhymeLines: ['Bounce up high and touch the sky,', 'Red crayon petals wave goodbye!'],
    caption: 'Bounce up high and touch the sky, red crayon petals wave goodbye!',
    clipKey: 'sticker_red_1',
  },
  {
    id: 'sticker-red-2',
    biome: 'red',
    indexInBiome: 2,
    title: 'Cozy Hearth-Heart',
    icon: '❤️',
    motif: 'red-rainbow-core',
    rhymeLines: ["Deep inside the rainbow's core,", 'Glows a warm red hug and more!'],
    caption: "Deep inside the rainbow's core, glows a warm red hug and more!",
    clipKey: 'sticker_red_2',
  },
  {
    id: 'sticker-orange-1',
    biome: 'orange',
    indexInBiome: 1,
    title: 'Dizzy Spiral Sun',
    icon: '🌀',
    motif: 'terracotta-spiral-sun',
    rhymeLines: ['Round and round in cinnamon cheer,', 'Two yellow sun-legs tiptoe here!'],
    caption: 'Round and round in cinnamon cheer, two yellow sun-legs tiptoe here!',
    clipKey: 'sticker_orange_1',
  },
  {
    id: 'sticker-orange-2',
    biome: 'orange',
    indexInBiome: 2,
    title: 'Terracotta Pinwheel',
    icon: '🌬️',
    motif: 'apricot-pinwheel',
    rhymeLines: ['Catch a breeze and spin with glee,', 'Warm orange whispers carry me!'],
    caption: 'Catch a breeze and spin with glee, warm orange whispers carry me!',
    clipKey: 'sticker_orange_2',
  },
  {
    id: 'sticker-yellow-1',
    biome: 'yellow',
    indexInBiome: 1,
    title: 'Secret Lemon Star',
    icon: '⭐',
    motif: 'invisible-ink-star',
    rhymeLines: ['Hidden ink that loves to play,', 'Tickle-Glow brings stars to stay!'],
    caption: 'Hidden ink that loves to play, Tickle-Glow brings stars to stay!',
    clipKey: 'sticker_yellow_1',
  },
  {
    id: 'sticker-yellow-2',
    biome: 'yellow',
    indexInBiome: 2,
    title: 'Giggle-Cloud Kite',
    icon: '🪁',
    motif: 'buttercup-kite',
    rhymeLines: ['Flutter high on honey air,', 'A yellow ribbon giggles there!'],
    caption: 'Flutter high on honey air, a yellow ribbon giggles there!',
    clipKey: 'sticker_yellow_2',
  },
  {
    id: 'sticker-green-1',
    biome: 'green',
    indexInBiome: 1,
    title: 'Belly-Sprout Buddy',
    icon: '🌱',
    motif: 'emerald-belly-sprout',
    rhymeLines: ['One tiny leaf on Wigglebean,', 'Grew into jungles bright and green!'],
    caption: 'One tiny leaf on Wigglebean, grew into jungles bright and green!',
    clipKey: 'sticker_green_1',
  },
  {
    id: 'sticker-green-2',
    biome: 'green',
    indexInBiome: 2,
    title: 'Ribbit Dewdrop',
    icon: '🐸',
    motif: 'emerald-frog-leaf',
    rhymeLines: ['Shy little frog upon a vine,', 'Croaks out a song in emerald shine!'],
    caption: 'Shy little frog upon a vine, croaks out a song in emerald shine!',
    clipKey: 'sticker_green_2',
  },
  {
    id: 'sticker-blue-1',
    biome: 'blue',
    indexInBiome: 1,
    title: 'Daydream Soap Bubble',
    icon: '🫧',
    motif: 'shimmer-bubble',
    rhymeLines: ['Float up soft and shimmer blue,', 'A wobbling bubble made for two!'],
    caption: 'Float up soft and shimmer blue, a wobbling bubble made for two!',
    clipKey: 'sticker_blue_1',
  },
  {
    id: 'sticker-blue-2',
    biome: 'blue',
    indexInBiome: 2,
    title: 'Whale-Cloud Spout',
    icon: '🐋',
    motif: 'sky-whale-spout',
    rhymeLines: ['Splish and splash and pitter-plop,', 'Sleepy sky whales never stop!'],
    caption: 'Splish and splash and pitter-plop, sleepy sky whales never stop!',
    clipKey: 'sticker_blue_2',
  },
  {
    id: 'sticker-violet-1',
    biome: 'violet',
    indexInBiome: 1,
    title: 'Pink Lightning Zigzag',
    icon: '⚡',
    motif: 'pink-aurora-zigzag',
    rhymeLines: ['Zippity-zag across the night,', 'Hot-pink crayon streaks of light!'],
    caption: 'Zippity-zag across the night, hot-pink crayon streaks of light!',
    clipKey: 'sticker_violet_1',
  },
  {
    id: 'sticker-violet-2',
    biome: 'violet',
    indexInBiome: 2,
    title: 'Three-Tuft Crown',
    icon: '👑',
    motif: 'wigglebean-tuft-crown',
    rhymeLines: ['Three charcoal tufts and eighteen feet,', "Make Emma's storybook complete!"],
    caption: "Three charcoal tufts and eighteen feet, make Emma's storybook complete!",
    clipKey: 'sticker_violet_2',
  },
] as const;

/** Unified cozy copy for Title Screen, Free-Paint Crayon Studio, Keepsake Gallery, and gentle prompts. */
export const STUDIO_AND_GALLERY_COPY = {
  gameTitle: "Emma's Rainbow Sketchbook",
  titleTagline: 'A Living Crayon Adventure starring Wigglebean!',
  titleTaglineIcon: '🖍️🌈',
  buttons: {
    play: { icon: '🌈', label: 'Open Sketchbook' },
    continue: { icon: '🐾', label: 'Keep Playing' },
    studio: { icon: '🎨', label: 'Crayon Studio' },
    gallery: { icon: '🖼️', label: 'Keepsake Gallery' },
    storyReplay: { icon: '📖', label: 'Read Story' },
    backToHub: { icon: '🏠', label: 'Rainbow Hub' },
    readAloudOn: { icon: '🔊', label: 'Read Aloud: On' },
    readAloudOff: { icon: '🔇', label: 'Read Aloud: Off' },
  },
  studioWelcome: {
    clipKey: 'studio_welcome',
    icon: '🎨🖍️',
    tone: 'playful' as NarrationTone,
    text: "Emma's Crayon Studio! Scribble, swirl, stamp stickers, and make your own magic page!",
  },
  studioCheerToasts: [
    '✨ Scritch-scratch masterpiece! Wigglebean gives it eighteen thumbs-up!',
    '🌈 Ooh, look at those bold colors—even the Grumble-Smudge is clapping!',
    '💖 Saved to your Keepsake Gallery! Ready for another crayon creation?',
  ] as readonly string[],
  galleryTitle: "Emma's Keepsake Gallery",
  gallerySubtitle: 'Original Drawings, Found Stickers & Crayon Studio Masterpieces!',
  originalArtPlaques: {
    creature: {
      asset: '/rainbow-sketchbook/assets/art/emma-original-creature.jpg',
      icon: '🐾🩷',
      title: 'Meet the Real Wigglebean',
      caption: 'Drawn in wax crayon by Emma—eighteen wiggly legs, three hair tufts, and a green belly sprout!',
    },
    rainbow: {
      asset: '/rainbow-sketchbook/assets/art/emma-original-rainbow.jpg',
      icon: '🌈🌀',
      title: "Emma's Original Rainbow",
      caption: 'Featuring the blazing red core, dizzy spiral sun, pink sky zigzags, and our friend the Grumble-Smudge!',
    },
  },
  stickerFoundToastPrefix: '🌟 New Keepsake Sticker!',
} as const;

/** Build a flat lookup dictionary of every narration clip key across the entire game. */
function buildNarrationClipMap(): Readonly<Record<string, NarrationClipEntry>> {
  const clips: Record<string, NarrationClipEntry> = {};

  const add = (entry: NarrationClipEntry): void => {
    clips[entry.clipKey] = entry;
  };

  add({ ...TITLE_NARRATION_LINE });

  for (const page of OPENING_SPREADS) {
    add({ clipKey: page.clipKey, text: page.text, tone: page.tone, icon: page.icon });
  }

  add({
    clipKey: HUB_WELCOME_LINE.clipKey,
    text: HUB_WELCOME_LINE.text,
    tone: HUB_WELCOME_LINE.tone,
    icon: HUB_WELCOME_LINE.icon,
  });
  add({
    clipKey: HUB_POST_FINALE_LINE.clipKey,
    text: HUB_POST_FINALE_LINE.text,
    tone: HUB_POST_FINALE_LINE.tone,
    icon: HUB_POST_FINALE_LINE.icon,
  });

  for (const reaction of HUB_PROGRESS_REACTIONS) {
    add({
      clipKey: reaction.clipKey,
      text: reaction.text,
      tone: reaction.tone,
      icon: reaction.icon,
    });
  }

  for (const color of RAINBOW_COLOR_ORDER) {
    const biome = BIOME_STORIES[color];
    add({
      clipKey: biome.introAudioClipKey,
      text: `${biome.introSpread[0].text} ${biome.introSpread[1].text}`,
      tone: biome.introSpread[0].tone,
      icon: biome.icon,
    });
    for (const introLine of biome.introSpread) {
      add({ ...introLine });
    }
    for (const line of biome.npc.greetings) {
      add({ ...line });
    }
    for (const line of biome.npc.hints) {
      add({ ...line });
    }
    add({ ...biome.npc.rescued });
    add({ ...biome.colorRestoredLine });
    for (const whisper of biome.whisperNotes) {
      add({ ...whisper });
    }
  }

  add({
    clipKey: HERO_PROFILE.voiceClipKeys.giggle1,
    text: 'Hee-hee-wiggle-whoosh!',
    tone: 'silly',
    icon: HERO_PROFILE.icon,
    speaker: HERO_PROFILE.name,
  });
  add({
    clipKey: HERO_PROFILE.voiceClipKeys.giggle2,
    text: 'Scritch-scratch-hee-hee!',
    tone: 'silly',
    icon: HERO_PROFILE.icon,
    speaker: HERO_PROFILE.name,
  });
  add({
    clipKey: HERO_PROFILE.voiceClipKeys.yay,
    text: 'Boing-a-loo, yay!',
    tone: 'excited',
    icon: HERO_PROFILE.icon,
    speaker: HERO_PROFILE.name,
  });
  add({
    clipKey: GRUMBLE_SMUDGE_PROFILE.voiceClipKeys.sneeze,
    text: 'Uh-oh... sniff... AAA-SMUDGE!',
    tone: 'playful',
    icon: GRUMBLE_SMUDGE_PROFILE.iconBefore,
    speaker: GRUMBLE_SMUDGE_PROFILE.name,
  });

  for (const line of GRUMBLE_SMUDGE_PROFILE.shyLines) {
    add({ ...line });
  }
  for (const line of GRUMBLE_SMUDGE_PROFILE.happyLines) {
    add({ ...line });
  }

  for (const page of FINALE_SPREADS) {
    add({ clipKey: page.clipKey, text: page.text, tone: page.tone, icon: page.icon });
  }

  add({ ...EMMA_DEDICATION });
  add({ ...STUDIO_AND_GALLERY_COPY.studioWelcome });

  for (const sticker of KEEPSAKE_STICKERS) {
    add({
      clipKey: sticker.clipKey,
      text: `${sticker.title}! ${sticker.caption}`,
      tone: 'celebration',
      icon: sticker.icon,
    });
  }

  return clips;
}

/** Flat map of every narration clip in Emma's Rainbow Sketchbook, keyed by `clipKey`. */
export const ALL_NARRATION_CLIPS: Readonly<Record<string, NarrationClipEntry>> =
  buildNarrationClipMap();

/** Look up a biome's full story, NPC dialogue, gift, and whispers. */
export function getBiomeStory(color: RainbowColor): BiomeStoryData {
  return BIOME_STORIES[color];
}

/** Safely get the Rainbow Hub reaction for any count of restored colors (clamped to 0..6). */
export function getHubReaction(restoredCount: number): HubProgressReaction {
  const clamped = Math.max(0, Math.min(6, Math.floor(restoredCount)));
  return HUB_PROGRESS_REACTIONS[clamped] ?? HUB_PROGRESS_REACTIONS[0];
}

/** Get the 2 Keepsake Stickers belonging to a specific biome. */
export function getStickersForBiome(color: RainbowColor): readonly KeepsakeSticker[] {
  return KEEPSAKE_STICKERS.filter((sticker) => sticker.biome === color);
}

/** Look up a Keepsake Sticker by its unique ID. */
export function getStickerById(id: string): KeepsakeSticker | undefined {
  return KEEPSAKE_STICKERS.find((sticker) => sticker.id === id);
}

/** Look up narration text & metadata by `clipKey`. */
export function getNarrationClip(clipKey: string): NarrationClipEntry | undefined {
  return ALL_NARRATION_CLIPS[clipKey];
}
