/** Treat an election as archived only after its calendar day ends in Slovakia. */
export function isElectionPast(electionDate: string, now: Date = new Date()): boolean {
  const slovakDate = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Bratislava', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
  return slovakDate > electionDate;
}
