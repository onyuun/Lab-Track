// The rules a group leader agrees to before their first request.
// Change LAB_RULES_VERSION when the rules change, so the agreement records which version was read.
export const LAB_RULES_VERSION = 1

export const LAB_RULES: { title: string; body: string }[] = [
  {
    title: 'Bring your school ID',
    body: "The NAS holds the group leader's ID while the group has items. It's given back once everything is returned and checked.",
  },
  {
    title: 'Check every item at pickup',
    body: 'Look over everything as soon as you get it. Report anything missing or broken within 15 minutes, or it counts as happening during your use.',
  },
  {
    title: 'Handle equipment with care',
    body: "Follow the lab manual and your teacher. Check your wiring and the IC's pins before you power a circuit.",
  },
  {
    title: 'Keep items in the lab',
    body: "Don't take items out of the lab or swap them with other groups. Ask the NAS if you need something else.",
  },
  {
    title: 'Return everything on time',
    body: 'Bring all items back to the lab desk by the return time. Late returns are recorded on your group.',
  },
  {
    title: 'Damage and losses are charged',
    body: "Items found missing or damaged on return are reviewed by the lab admin and charged to the group leader's school account.",
  },
  {
    title: 'No food or drinks at the benches',
    body: 'Keep the work area clean and dry, and tidy up before you leave.',
  },
]
