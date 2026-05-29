export const WORDS = [
  "apple", "banana", "pizza", "rocket", "dragon", "elephant", "guitar", "umbrella",
  "rainbow", "snowman", "lighthouse", "submarine", "butterfly", "volcano", "tornado",
  "cactus", "penguin", "dolphin", "giraffe", "kangaroo", "octopus", "porcupine",
  "platypus", "flamingo", "chameleon", "crocodile", "cheetah", "gorilla", "jellyfish",
  "starfish", "seahorse", "lobster", "scorpion", "firefly", "dragonfly", "caterpillar",
  "sandwich", "hamburger", "hot dog", "popcorn", "cupcake", "waffle", "pretzel",
  "lollipop", "pineapple", "watermelon", "strawberry", "blueberry", "avocado",
  "broccoli", "carrot", "pumpkin", "mushroom", "corn", "cucumber", "tomato",
  "bicycle", "motorcycle", "helicopter", "submarine", "sailboat", "skateboard",
  "rollercoaster", "ferris wheel", "parachute", "blimp", "spaceship", "rocket",
  "castle", "igloo", "lighthouse", "pyramid", "skyscraper", "treehouse", "windmill",
  "bridge", "tunnel", "waterfall", "volcano", "glacier", "desert", "jungle",
  "crown", "sword", "shield", "treasure", "lantern", "compass", "hourglass",
  "telescope", "microscope", "magnet", "battery", "calculator", "headphones",
  "camera", "television", "piano", "guitar", "violin", "trumpet", "drum",
  "paintbrush", "pencil", "scissors", "ruler", "eraser", "stapler", "clipboard",
  "backpack", "suitcase", "purse", "wallet", "sunglasses", "umbrella", "hat",
  "glove", "sock", "boot", "sneaker", "scarf", "jacket", "pajamas",
  "pillow", "blanket", "candle", "clock", "mirror", "ladder", "broom",
  "watering can", "shovel", "rake", "lawnmower", "wheelbarrow", "tent",
  "campfire", "fishing rod", "binoculars", "magnifying glass", "trophy",
  "medal", "balloon", "kite", "yo-yo", "frisbee", "boomerang", "pinwheel",
  "dominos", "chess", "puzzle", "dart", "bow and arrow", "boxing glove",
  "surfboard", "snowboard", "skis", "hockey stick", "basketball hoop",
  "swimming pool", "diving board", "trampoline", "swing", "slide", "seesaw",
  "bathtub", "shower", "toilet", "sink", "faucet", "soap", "toothbrush",
  "comb", "hairdryer", "shaving cream", "toilet paper",
  "refrigerator", "microwave", "toaster", "blender", "coffee maker", "kettle",
  "frying pan", "pot", "whisk", "rolling pin", "oven mitt",
  "doctor", "nurse", "astronaut", "firefighter", "police officer", "chef",
  "teacher", "pilot", "sailor", "knight", "wizard", "vampire", "pirate",
  "cowboy", "ninja", "superhero", "ghost", "robot", "alien", "mermaid",
  "tornado", "lightning", "snowflake", "rainbow", "cloud", "fog", "hail",
  "sunset", "moonrise", "eclipse", "meteor", "comet", "black hole",
  "ocean", "island", "cave", "cliff", "swamp", "forest", "meadow",
  "quicksand", "avalanche", "earthquake", "blizzard", "hurricane",
  "library", "museum", "hospital", "airport", "train station", "stadium",
  "playground", "farm", "factory", "circus", "aquarium", "zoo",
  "monday", "birthday", "christmas", "halloween", "summer", "winter",
  "mirror", "shadow", "echo", "dream", "magic", "wish", "luck",
  "potion", "spell", "wand", "crystal ball", "genie lamp",
  "skateboard trick", "moonwalk", "cartwheel", "handstand", "somersault",
  "sneeze", "yawn", "hiccup", "burp", "snore", "whistle", "wink",
  "tiptoe", "skip", "hop", "spin", "crawl", "march", "shuffle",
];

export function getRandomWords(): string[] {
  const used = new Set<number>();
  const result: string[] = [];
  while (result.length < 3) {
    const i = Math.floor(Math.random() * WORDS.length);
    if (!used.has(i)) { used.add(i); result.push(WORDS[i]); }
  }
  return result;
}
