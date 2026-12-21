export const journalismPathways = {
  writing: {
    title: 'Writing and Reporting',
    courses: [
      { code: 'JRL 335S', title: 'Video and Audio News Writing' },
      { code: 'JRL 420S', title: 'Feature Writing' },
      { code: 'JRL 426S', title: 'Investigative Reporting' },
    ],
  },
  broadcast: {
    title: 'Broadcast and Audio',
    courses: [
      { code: 'JRL 315S', title: 'Video Editing', pending: true },
      { code: 'JRL 335S', title: 'Video and Audio News Writing' },
      { code: 'JRL 386S', title: 'Beginning Video Reporting' },
    ],
  },
  creative: {
    title: 'Creative Content Production',
    courses: [
      { code: 'JRL 315S', title: 'Video Editing', pending: true },
      { code: 'MDIA 320S', title: 'News and Sports Photography' },
      { code: 'MDIA 340S', title: 'Creative Video Production' },
    ],
  },
};

export function recommendedJournalismPathway(interest) {
  return ({ reporting: 'writing', video: 'broadcast', television: 'broadcast', visual: 'creative', documentary: 'creative' })[interest] || 'writing';
}
