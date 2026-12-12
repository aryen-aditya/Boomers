import type { ChallengeState, ChallengeType, Destination, LandmarkItem } from '../types/game';
import { computeSparkReward } from '../realtime/roomLogic';

export function classifyChallengeType(landmarkName: string): ChallengeType {
  const lower = landmarkName.toLowerCase();
  if (
    lower.includes('bungee') ||
    lower.includes('bungy') ||
    lower.includes('swing')
  ) {
    return 'Adrenaline Vibe';
  }
  if (
    lower.includes('rafting') ||
    lower.includes('water') ||
    lower.includes('jet ski') ||
    lower.includes('boat')
  ) {
    return 'River Crew Quiz';
  }
  if (
    lower.includes('safari') ||
    lower.includes('leopard') ||
    lower.includes('elephant')
  ) {
    return 'Safari Spotter';
  }
  if (
    lower.includes('zip') ||
    lower.includes('sky') ||
    lower.includes('para') ||
    lower.includes('balloon')
  ) {
    return 'Sky High Vote';
  }
  return 'Vibe Check';
}

export function buildChallengeForLandmark(
  destination: Destination,
  landmark: LandmarkItem
): Omit<ChallengeState, 'votes' | 'resolved'> {
  const type = classifyChallengeType(landmark.name);
  const sparkReward = computeSparkReward(destination.landmarks.length);

  let prompt = `Squad check-in at ${landmark.name}: what's the game plan?`;
  let options: [string, string, string, string] = [
    'Full send - everyone together!',
    'Nominate the bravest friend first',
    'Capture the reaction video first',
    'Chai break first, then dive in',
  ];

  if (type === 'Adrenaline Vibe') {
    prompt = `Standing at ${landmark.name} in ${destination.place} - who jumps first?`;
    options = [
      'Me! Countdown from 3 right now',
      'Rock-paper-scissors loser goes first',
      'Tandem / back-to-back hype squad',
      'Let the GoPro roll and send it',
    ];
  } else if (type === 'River Crew Quiz') {
    prompt = `Before hitting the water at ${landmark.name}, what's the #1 golden rule?`;
    options = [
      'Helmet & life-jacket buckled tight',
      'Front row takes the biggest splash',
      'Listen to the river guide together',
      'All of the above - safety & hype!',
    ];
  } else if (type === 'Safari Spotter') {
    prompt = `Spotting wildlife at ${landmark.name} - how does the crew boost luck?`;
    options = [
      'Whisper mode & binoculars at dawn',
      'Eyes on ridges and waterholes',
      'Zero flash, respect the wild',
      'Everyone watches a different angle',
    ];
  } else if (type === 'Sky High Vote') {
    prompt = `Taking off at ${landmark.name} - what's the soundtrack in your head?`;
    options = [
      'Pure wind & mountain silence',
      'Main-character Bollywood anthem',
      'Laughing the entire flight down',
      'Scenic photo-op mode activated',
    ];
  }

  return {
    id: `${landmark.id}-${Date.now()}`,
    landmarkId: landmark.id,
    landmarkName: landmark.name,
    bookingUrl: landmark.bookingUrl,
    type,
    prompt,
    options,
    sparkReward,
  };
}
