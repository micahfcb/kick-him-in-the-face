/**
 * Public entry to the simulation. The renderer, the interface and the tests
 * import from here. Rules live in ./game/, one module per concern.
 */
export * from "./game/types.ts";
export { aim, aimGuide, kickLines, kickThreat } from "./game/aiming.ts";
export { chaseRoute, freeBall } from "./game/chase.ts";
export { kickRange } from "./game/flight.ts";
export { placementBonus } from "./game/knockouts.ts";
export { powerBlock, usePower, usePowerFor } from "./game/powers.ts";
export { createGame } from "./game/setup.ts";
export { goalAt, inGoal } from "./game/shelters.ts";
export { nextSkill } from "./game/skill.ts";
export { cupLeader } from "./game/standings.ts";
export { step } from "./game/tick.ts";
