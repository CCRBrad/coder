import { ttlMsToAutostop } from "./ttl";

describe("ttlMsToAutostop", () => {
	it.each<[number | undefined, { autostopEnabled: boolean; ttl: number }]>([
		[undefined, { autostopEnabled: false, ttl: 0 }],
		[0, { autostopEnabled: false, ttl: 0 }],
		[720_000, { autostopEnabled: true, ttl: 0.2 }],
		[1_800_000, { autostopEnabled: true, ttl: 0.5 }],
		[4_320_000, { autostopEnabled: true, ttl: 1.2 }],
		[28_800_000, { autostopEnabled: true, ttl: 8 }],
	])("converts %p ms to %p", (ttlMs, expected) => {
		expect(ttlMsToAutostop(ttlMs)).toEqual(expected);
	});
});
