import { durationInHours } from "#/utils/time";

export type Autostop = {
	autostopEnabled: boolean;
	ttl: number;
};

export const emptyTTL = 0;

export const ttlMsToAutostop = (ttl_ms?: number): Autostop =>
	ttl_ms
		? { autostopEnabled: true, ttl: durationInHours(ttl_ms) }
		: { autostopEnabled: false, ttl: 0 };
