// Types for the generated `tableProtocol.js` (only what `codec.ts` uses).
export interface StaticMessageType {
  verify(message: object): string | null;
  create(properties: object): object;
  encode(message: object): { finish(): Uint8Array };
  decode(reader: Uint8Array): object;
  toObject(message: object, options?: object): Record<string, unknown>;
}

export const velvet_noir: {
  table: { v1: { ClientPacket: StaticMessageType; ServerPacket: StaticMessageType } };
};
