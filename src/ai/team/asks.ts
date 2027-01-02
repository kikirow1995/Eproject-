// What there is to press under "Ask AI" before anything has been said, on the company's own side of the app.

/** What can be asked, and what of it is only there for somebody that it does that for (see SKILLS). */
type Asked = [words: string, skill?: string]

/** The last day that has been worked from eight until half past four: today once that is over, or else the working day before it. */
function lastWorked(now = new Date()): string {
  const [day, over] = [now.getDay(), now.getHours() * 60 + now.getMinutes() >= 990]
  if (over && day > 0 && day < 6) return 'today'
  return day < 2 ? 'Friday' : 'yesterday'
}
/** `done`: there is a job that has been completed, whose hours could be wrong. */
export const asksOf = (boss: boolean, onJob: boolean, done: boolean): Asked[] =>
  boss
    ? onJob
      ? [['What is still to be done on this job, and what has it cost so far?'], ['Book another visit to this job for Thursday morning'], ['Put the price at £450 and mark it as invoiced today'], ['Write a text to the client to say when we are coming']]
      : [['What is on tomorrow, and who is free?'], ['What are we owed, and what is there still to invoice?'], ['Put in a job for a new client and book it for Thursday morning'], ['I have already done a job for a new client: put it in and invoice it'], ['Write a quote for a new client for garden lights, £450'], ...(done ? [['I worked 6 hours on my last job, not 10'] as Asked] : []), ['Which certificates run out in the next two months?']]
    : onJob
      ? [['What is there to do on this job?'], ['Write a note on this job', 'team_notes'], ['Put down 2 hours on this job for today', 'team_hours'], ['Put what I used on this job', 'team_costs']]
      : [['What am I on tomorrow?'], [`Put down 8 to 4:30 for ${lastWorked()}, with half an hour for lunch`, 'team_hours'], ['File a receipt on the job I am on', 'team_costs'], ['Remind me to restock the van on Monday', 'team_tasks'], ['Ask for Friday off', 'team_leave'], ['How much holiday have I got left?']]
