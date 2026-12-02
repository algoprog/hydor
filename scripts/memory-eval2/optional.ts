// The parts of the app that only the candidate build has (workstreams B and C), as namespaces, or null when the checkout
// this is bundled against does not have them. run-replay.sh writes this file again inside the checkout it builds, from
// what is there; this copy (all null) is what a checkout without them gets.
export const triggers: any = null;
export const fold: any = null;
export const hub: any = null;
export const lean: any = null;
export const triggersBackfill: any = null;
