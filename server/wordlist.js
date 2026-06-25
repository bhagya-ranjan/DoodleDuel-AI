// Word bank for the drawing game. Kept simple: one flat pool for now.
// Structured as an array so difficulty tiers can be added later without
// changing any code that consumes it.
const WORDS = [
  'apple', 'banana', 'guitar', 'rocket', 'umbrella', 'castle', 'dragon',
  'bicycle', 'volcano', 'penguin', 'sandwich', 'telescope', 'lighthouse',
  'octopus', 'pyramid', 'cactus', 'helicopter', 'snowman', 'pirate',
  'robot', 'mushroom', 'waterfall', 'butterfly', 'campfire', 'kangaroo',
  'submarine', 'tornado', 'jellyfish', 'skateboard', 'avocado', 'compass',
  'igloo', 'mermaid', 'parachute', 'scarecrow', 'tractor', 'unicorn',
  'volleyball', 'windmill', 'zombie', 'astronaut', 'bonfire', 'crown',
  'dinosaur', 'eclipse', 'flamingo', 'glacier', 'hammock', 'jukebox',
  'kite', 'lantern', 'moustache', 'noodle', 'oasis', 'piano', 'quicksand',
  'raccoon', 'spaceship', 'treasure', 'wizard',
  'xylophone', 'yacht', 'zebra', 'anchor', 'beehive', 'chandelier',
  'drawbridge', 'earthquake', 'fireworks', 'gondola', 'hourglass',
  'iceberg', 'jigsaw', 'koala', 'labyrinth', 'mountain', 'narwhal',
  'origami', 'periscope', 'quill', 'rainbow', 'satellite', 'treehouse',
];

function getRandomWords(count, exclude = []) {
  const excludeSet = new Set(exclude);
  const pool = WORDS.filter((w) => !excludeSet.has(w));
  const chosen = [];
  const poolCopy = [...pool];
  for (let i = 0; i < count && poolCopy.length > 0; i++) {
    const idx = Math.floor(Math.random() * poolCopy.length);
    chosen.push(poolCopy.splice(idx, 1)[0]);
  }
  return chosen;
}

module.exports = { WORDS, getRandomWords };
