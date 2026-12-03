/*eslint-disable block-scoped-var, id-length, no-control-regex, no-magic-numbers, no-prototype-builtins, no-redeclare, no-shadow, no-var, sort-vars*/
import $protobuf from "protobufjs/minimal.js";

const $Reader = $protobuf.Reader, $Writer = $protobuf.Writer, $util = $protobuf.util;

const $root = $protobuf.roots["default"] || ($protobuf.roots["default"] = {});

export const velvet_noir = $root.velvet_noir = (() => {

    const velvet_noir = {};

    velvet_noir.table = (function() {

        const table = {};

        table.v1 = (function() {

            const v1 = {};

            v1.ClientIntentType = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "CLIENT_INTENT_UNSPECIFIED"] = 0;
                values[valuesById[1] = "REQ_SIT_AT_SEAT"] = 1;
                values[valuesById[2] = "REQ_TABLE_ACTION"] = 2;
                values[valuesById[3] = "REQ_LEAVE_SEAT"] = 3;
                values[valuesById[4] = "REQ_SPECTATE_TABLE"] = 4;
                values[valuesById[5] = "REQ_SYNC_TABLE"] = 5;
                values[valuesById[6] = "REQ_QUEUE_TABLE"] = 6;
                values[valuesById[7] = "REQ_LEAVE_QUEUE"] = 7;
                values[valuesById[8] = "REQ_SYNC_FLOOR"] = 8;
                values[valuesById[9] = "REQ_FLOOR_EMOTE"] = 9;
                values[valuesById[10] = "REQ_SHARD_HOP"] = 10;
                values[valuesById[11] = "REQ_CREATE_PRIVATE_LOBBY"] = 11;
                values[valuesById[12] = "REQ_JOIN_PRIVATE_LOBBY"] = 12;
                values[valuesById[13] = "REQ_UPDATE_LOBBY_CONFIG"] = 13;
                values[valuesById[14] = "REQ_SPECTATOR_REACTION"] = 14;
                values[valuesById[15] = "REQ_EQUIP_COSMETIC"] = 15;
                values[valuesById[16] = "REQ_CLAIM_MISSION"] = 16;
                values[valuesById[17] = "REQ_ORDER_TABLE_SERVICE"] = 17;
                values[valuesById[18] = "REQ_CHANGE_FLOOR"] = 18;
                values[valuesById[19] = "REQ_SLOT_SPIN"] = 19;
                return values;
            })();

            v1.GameType = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "GAME_TYPE_UNSPECIFIED"] = 0;
                values[valuesById[1] = "TEEN_PATTI"] = 1;
                values[valuesById[2] = "TEXAS_HOLDEM"] = 2;
                values[valuesById[3] = "BLACKJACK"] = 3;
                values[valuesById[4] = "ROULETTE"] = 4;
                values[valuesById[5] = "SLOTS"] = 5;
                return values;
            })();

            v1.TeenPattiVariant = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "TEEN_PATTI_VARIANT_UNSPECIFIED"] = 0;
                values[valuesById[1] = "CLASSIC"] = 1;
                values[valuesById[2] = "MUFLIS"] = 2;
                values[valuesById[3] = "AK47"] = 3;
                values[valuesById[4] = "NINE_NINE_NINE"] = 4;
                values[valuesById[5] = "HUKAM"] = 5;
                return values;
            })();

            v1.CasinoFloor = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "FLOOR_UNSPECIFIED"] = 0;
                values[valuesById[1] = "VELVET_PARLOR"] = 1;
                values[valuesById[2] = "NEON_PIT"] = 2;
                values[valuesById[3] = "CRIMSON_PENTHOUSE"] = 3;
                return values;
            })();

            v1.HoldemStreet = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "STREET_UNSPECIFIED"] = 0;
                values[valuesById[1] = "PREFLOP"] = 1;
                values[valuesById[2] = "FLOP"] = 2;
                values[valuesById[3] = "TURN"] = 3;
                values[valuesById[4] = "RIVER"] = 4;
                return values;
            })();

            v1.TableActionType = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "TABLE_ACTION_UNSPECIFIED"] = 0;
                values[valuesById[1] = "PEEK_CARDS"] = 1;
                values[valuesById[2] = "CALL_BLIND"] = 2;
                values[valuesById[3] = "RAISE_BLIND"] = 3;
                values[valuesById[4] = "CHAAL"] = 4;
                values[valuesById[5] = "RAISE_CHAAL"] = 5;
                values[valuesById[6] = "PACK_FOLD"] = 6;
                values[valuesById[7] = "REQUEST_SIDESHOW"] = 7;
                values[valuesById[8] = "RESPOND_SIDESHOW"] = 8;
                values[valuesById[9] = "SHOW"] = 9;
                values[valuesById[10] = "SET_CLIENT_SEED"] = 10;
                values[valuesById[11] = "CHECK"] = 11;
                values[valuesById[12] = "CALL"] = 12;
                values[valuesById[13] = "BET"] = 13;
                values[valuesById[14] = "RAISE"] = 14;
                values[valuesById[15] = "ALL_IN"] = 15;
                values[valuesById[16] = "BJ_HIT"] = 16;
                values[valuesById[17] = "BJ_STAND"] = 17;
                values[valuesById[18] = "BJ_DOUBLE_DOWN"] = 18;
                values[valuesById[19] = "BJ_SPLIT"] = 19;
                values[valuesById[20] = "BJ_INSURANCE"] = 20;
                values[valuesById[21] = "BJ_DECLINE_INSURANCE"] = 21;
                values[valuesById[22] = "BJ_PLACE_BET"] = 22;
                values[valuesById[23] = "ROULETTE_PLACE_BET"] = 23;
                values[valuesById[24] = "ROULETTE_CLEAR_BETS"] = 24;
                values[valuesById[25] = "ROULETTE_SPIN"] = 25;
                values[valuesById[26] = "BJ_SURRENDER"] = 26;
                return values;
            })();

            v1.RouletteBetType = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "ROULETTE_BET_UNSPECIFIED"] = 0;
                values[valuesById[1] = "STRAIGHT"] = 1;
                values[valuesById[2] = "SPLIT"] = 2;
                values[valuesById[3] = "STREET"] = 3;
                values[valuesById[4] = "CORNER"] = 4;
                values[valuesById[5] = "RED"] = 5;
                values[valuesById[6] = "BLACK"] = 6;
                values[valuesById[7] = "ODD"] = 7;
                values[valuesById[8] = "EVEN"] = 8;
                values[valuesById[9] = "DOZEN_1"] = 9;
                values[valuesById[10] = "DOZEN_2"] = 10;
                values[valuesById[11] = "DOZEN_3"] = 11;
                values[valuesById[12] = "COLUMN_1"] = 12;
                values[valuesById[13] = "COLUMN_2"] = 13;
                values[valuesById[14] = "COLUMN_3"] = 14;
                values[valuesById[15] = "LOW_1_18"] = 15;
                values[valuesById[16] = "HIGH_19_36"] = 16;
                return values;
            })();

            v1.CosmeticSlot = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "COSMETIC_SLOT_UNSPECIFIED"] = 0;
                values[valuesById[1] = "SUIT_JACKET"] = 1;
                values[valuesById[2] = "WRISTWEAR"] = 2;
                values[valuesById[3] = "JEWELRY_RING"] = 3;
                values[valuesById[4] = "TABLE_PROP"] = 4;
                values[valuesById[5] = "CARD_BACK"] = 5;
                return values;
            })();

            v1.TableServiceItem = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "TABLE_SERVICE_UNSPECIFIED"] = 0;
                values[valuesById[1] = "VINTAGE_CHAMPAGNE"] = 1;
                values[valuesById[2] = "ESPRESSO_CUP"] = 2;
                values[valuesById[3] = "HAVANA_CIGAR"] = 3;
                return values;
            })();

            v1.MissionStatus = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "MISSION_STATUS_UNSPECIFIED"] = 0;
                values[valuesById[1] = "MISSION_IN_PROGRESS"] = 1;
                values[valuesById[2] = "MISSION_COMPLETED"] = 2;
                values[valuesById[3] = "MISSION_CLAIMED"] = 3;
                return values;
            })();

            v1.TeenPattiState = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "STATE_UNSPECIFIED"] = 0;
                values[valuesById[1] = "IDLE"] = 1;
                values[valuesById[2] = "BOOT_COLLECTION"] = 2;
                values[valuesById[3] = "DEAL_3_CARDS"] = 3;
                values[valuesById[4] = "BETTING_LOOP"] = 4;
                values[valuesById[5] = "SIDESHOW_PENDING"] = 5;
                values[valuesById[6] = "SHOWDOWN"] = 6;
                values[valuesById[7] = "POT_SETTLEMENT"] = 7;
                return values;
            })();

            v1.CardSuit = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "SUIT_UNSPECIFIED"] = 0;
                values[valuesById[1] = "SPADES"] = 1;
                values[valuesById[2] = "HEARTS"] = 2;
                values[valuesById[3] = "DIAMONDS"] = 3;
                values[valuesById[4] = "CLUBS"] = 4;
                return values;
            })();

            v1.CardRank = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "RANK_UNSPECIFIED"] = 0;
                values[valuesById[2] = "RANK_2"] = 2;
                values[valuesById[3] = "RANK_3"] = 3;
                values[valuesById[4] = "RANK_4"] = 4;
                values[valuesById[5] = "RANK_5"] = 5;
                values[valuesById[6] = "RANK_6"] = 6;
                values[valuesById[7] = "RANK_7"] = 7;
                values[valuesById[8] = "RANK_8"] = 8;
                values[valuesById[9] = "RANK_9"] = 9;
                values[valuesById[10] = "RANK_10"] = 10;
                values[valuesById[11] = "RANK_J"] = 11;
                values[valuesById[12] = "RANK_Q"] = 12;
                values[valuesById[13] = "RANK_K"] = 13;
                values[valuesById[14] = "RANK_A"] = 14;
                return values;
            })();

            v1.SeatStatus = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "SEAT_EMPTY"] = 0;
                values[valuesById[1] = "SEAT_WAITING"] = 1;
                values[valuesById[2] = "SEAT_ACTIVE"] = 2;
                values[valuesById[3] = "SEAT_FOLDED"] = 3;
                values[valuesById[4] = "SEAT_ALL_IN"] = 4;
                return values;
            })();

            v1.RejectionCode = (function() {
                const valuesById = {}, values = Object.create(valuesById);
                values[valuesById[0] = "REJECTION_UNSPECIFIED"] = 0;
                values[valuesById[1] = "MALFORMED_PACKET"] = 1;
                values[valuesById[2] = "UNAUTHENTICATED"] = 2;
                values[valuesById[3] = "TABLE_NOT_FOUND"] = 3;
                values[valuesById[4] = "SEAT_OCCUPIED"] = 4;
                values[valuesById[5] = "SEAT_OUT_OF_RANGE"] = 5;
                values[valuesById[6] = "ALREADY_SEATED"] = 6;
                values[valuesById[7] = "NOT_SEATED"] = 7;
                values[valuesById[8] = "NOT_YOUR_TURN"] = 8;
                values[valuesById[9] = "INVALID_STATE"] = 9;
                values[valuesById[10] = "INVALID_ACTION"] = 10;
                values[valuesById[11] = "INSUFFICIENT_CHIPS"] = 11;
                values[valuesById[12] = "BLIND_LIMIT_REACHED"] = 12;
                values[valuesById[13] = "SIDESHOW_NOT_ALLOWED"] = 13;
                values[valuesById[14] = "SHOW_NOT_ALLOWED"] = 14;
                values[valuesById[15] = "RATE_LIMITED"] = 15;
                values[valuesById[16] = "STALE_HAND"] = 16;
                values[valuesById[17] = "INVALID_INPUT"] = 17;
                values[valuesById[18] = "ALREADY_QUEUED"] = 18;
                values[valuesById[19] = "NOT_QUEUED"] = 19;
                values[valuesById[20] = "INSUFFICIENT_REPUTATION"] = 20;
                values[valuesById[21] = "LOBBY_PASS_EXHAUSTED"] = 21;
                values[valuesById[22] = "ROOM_NOT_FOUND"] = 22;
                values[valuesById[23] = "NOT_LOBBY_HOST"] = 23;
                values[valuesById[24] = "SPLIT_LIMIT_REACHED"] = 24;
                values[valuesById[25] = "INSURANCE_NOT_AVAILABLE"] = 25;
                values[valuesById[26] = "NO_SHARD_AVAILABLE"] = 26;
                return values;
            })();

            v1.ReqSitAtSeat = (function() {

                function ReqSitAtSeat(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqSitAtSeat.prototype.tableId = "";
                ReqSitAtSeat.prototype.seatIndex = 0;
                ReqSitAtSeat.prototype.buyInChips = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                ReqSitAtSeat.prototype.clientSeed = "";

                ReqSitAtSeat.create = function create(properties) {
                    return new ReqSitAtSeat(properties);
                };

                ReqSitAtSeat.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        writer.uint32(16).uint32(message.seatIndex);
                    if (message.buyInChips != null && Object.hasOwnProperty.call(message, "buyInChips"))
                        writer.uint32(24).int64(message.buyInChips);
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        writer.uint32(34).string(message.clientSeed);
                    return writer;
                };

                ReqSitAtSeat.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqSitAtSeat();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.seatIndex = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.buyInChips = reader.int64();
                                break;
                            }
                        case 4: {
                                message.clientSeed = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqSitAtSeat.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        if (!$util.isInteger(message.seatIndex))
                            return "seatIndex: integer expected";
                    if (message.buyInChips != null && Object.hasOwnProperty.call(message, "buyInChips"))
                        if (!$util.isInteger(message.buyInChips) && !(message.buyInChips && $util.isInteger(message.buyInChips.low) && $util.isInteger(message.buyInChips.high)))
                            return "buyInChips: integer|Long expected";
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        if (!$util.isString(message.clientSeed))
                            return "clientSeed: string expected";
                    return null;
                };

                ReqSitAtSeat.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqSitAtSeat)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqSitAtSeat: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqSitAtSeat();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.seatIndex != null)
                        message.seatIndex = object.seatIndex >>> 0;
                    if (object.buyInChips != null)
                        if ($util.Long)
                            message.buyInChips = $util.Long.fromValue(object.buyInChips, false);
                        else if (typeof object.buyInChips === "string")
                            message.buyInChips = parseInt(object.buyInChips, 10);
                        else if (typeof object.buyInChips === "number")
                            message.buyInChips = object.buyInChips;
                        else if (typeof object.buyInChips === "object")
                            message.buyInChips = new $util.LongBits(object.buyInChips.low >>> 0, object.buyInChips.high >>> 0).toNumber();
                    if (object.clientSeed != null)
                        message.clientSeed = String(object.clientSeed);
                    return message;
                };

                ReqSitAtSeat.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.tableId = "";
                        object.seatIndex = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.buyInChips = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.buyInChips = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.clientSeed = "";
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        object.seatIndex = message.seatIndex;
                    if (message.buyInChips != null && Object.hasOwnProperty.call(message, "buyInChips"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.buyInChips = typeof message.buyInChips === "number" ? BigInt(message.buyInChips) : $util.Long.fromBits(message.buyInChips.low >>> 0, message.buyInChips.high >>> 0, false).toBigInt();
                        else if (typeof message.buyInChips === "number")
                            object.buyInChips = options.longs === String ? String(message.buyInChips) : message.buyInChips;
                        else
                            object.buyInChips = options.longs === String ? $util.Long.prototype.toString.call(message.buyInChips) : options.longs === Number ? new $util.LongBits(message.buyInChips.low >>> 0, message.buyInChips.high >>> 0).toNumber() : message.buyInChips;
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        object.clientSeed = message.clientSeed;
                    return object;
                };

                ReqSitAtSeat.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqSitAtSeat.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqSitAtSeat";
                };

                return ReqSitAtSeat;
            })();

            v1.ReqTableAction = (function() {

                function ReqTableAction(properties) {
                    this.rouletteNumbers = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqTableAction.prototype.tableId = "";
                ReqTableAction.prototype.handId = "";
                ReqTableAction.prototype.action = 0;
                ReqTableAction.prototype.amount = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                ReqTableAction.prototype.acceptSideshow = false;
                ReqTableAction.prototype.clientSeed = "";
                ReqTableAction.prototype.handIndex = 0;
                ReqTableAction.prototype.rouletteBetType = 0;
                ReqTableAction.prototype.rouletteNumbers = $util.emptyArray;

                ReqTableAction.create = function create(properties) {
                    return new ReqTableAction(properties);
                };

                ReqTableAction.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(18).string(message.handId);
                    if (message.action != null && Object.hasOwnProperty.call(message, "action"))
                        writer.uint32(24).int32(message.action);
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        writer.uint32(32).int64(message.amount);
                    if (message.acceptSideshow != null && Object.hasOwnProperty.call(message, "acceptSideshow"))
                        writer.uint32(40).bool(message.acceptSideshow);
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        writer.uint32(50).string(message.clientSeed);
                    if (message.handIndex != null && Object.hasOwnProperty.call(message, "handIndex"))
                        writer.uint32(56).uint32(message.handIndex);
                    if (message.rouletteBetType != null && Object.hasOwnProperty.call(message, "rouletteBetType"))
                        writer.uint32(64).int32(message.rouletteBetType);
                    if (message.rouletteNumbers != null && message.rouletteNumbers.length) {
                        writer.uint32(74).fork();
                        for (let i = 0; i < message.rouletteNumbers.length; ++i)
                            writer.uint32(message.rouletteNumbers[i]);
                        writer.ldelim();
                    }
                    return writer;
                };

                ReqTableAction.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqTableAction();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.handId = reader.string();
                                break;
                            }
                        case 3: {
                                message.action = reader.int32();
                                break;
                            }
                        case 4: {
                                message.amount = reader.int64();
                                break;
                            }
                        case 5: {
                                message.acceptSideshow = reader.bool();
                                break;
                            }
                        case 6: {
                                message.clientSeed = reader.string();
                                break;
                            }
                        case 7: {
                                message.handIndex = reader.uint32();
                                break;
                            }
                        case 8: {
                                message.rouletteBetType = reader.int32();
                                break;
                            }
                        case 9: {
                                if (!(message.rouletteNumbers && message.rouletteNumbers.length))
                                    message.rouletteNumbers = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    if (end2 > reader.len)
                                        throw RangeError("index out of range");
                                    reader.len = end2;
                                    while (reader.pos < end2)
                                        message.rouletteNumbers.push(reader.uint32());
                                    if (reader.pos !== end2)
                                        throw RangeError("index out of range");
                                    reader.len = end;
                                } else
                                    message.rouletteNumbers.push(reader.uint32());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqTableAction.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.action != null && Object.hasOwnProperty.call(message, "action"))
                        switch (message.action) {
                        default:
                            return "action: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                        case 8:
                        case 9:
                        case 10:
                        case 11:
                        case 12:
                        case 13:
                        case 14:
                        case 15:
                        case 16:
                        case 17:
                        case 18:
                        case 19:
                        case 20:
                        case 21:
                        case 22:
                        case 23:
                        case 24:
                        case 25:
                        case 26:
                            break;
                        }
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        if (!$util.isInteger(message.amount) && !(message.amount && $util.isInteger(message.amount.low) && $util.isInteger(message.amount.high)))
                            return "amount: integer|Long expected";
                    if (message.acceptSideshow != null && Object.hasOwnProperty.call(message, "acceptSideshow"))
                        if (typeof message.acceptSideshow !== "boolean")
                            return "acceptSideshow: boolean expected";
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        if (!$util.isString(message.clientSeed))
                            return "clientSeed: string expected";
                    if (message.handIndex != null && Object.hasOwnProperty.call(message, "handIndex"))
                        if (!$util.isInteger(message.handIndex))
                            return "handIndex: integer expected";
                    if (message.rouletteBetType != null && Object.hasOwnProperty.call(message, "rouletteBetType"))
                        switch (message.rouletteBetType) {
                        default:
                            return "rouletteBetType: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                        case 8:
                        case 9:
                        case 10:
                        case 11:
                        case 12:
                        case 13:
                        case 14:
                        case 15:
                        case 16:
                            break;
                        }
                    if (message.rouletteNumbers != null && Object.hasOwnProperty.call(message, "rouletteNumbers")) {
                        if (!Array.isArray(message.rouletteNumbers))
                            return "rouletteNumbers: array expected";
                        for (let i = 0; i < message.rouletteNumbers.length; ++i)
                            if (!$util.isInteger(message.rouletteNumbers[i]))
                                return "rouletteNumbers: integer[] expected";
                    }
                    return null;
                };

                ReqTableAction.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqTableAction)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqTableAction: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqTableAction();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    switch (object.action) {
                    default:
                        if (typeof object.action === "number") {
                            message.action = object.action;
                            break;
                        }
                        break;
                    case "TABLE_ACTION_UNSPECIFIED":
                    case 0:
                        message.action = 0;
                        break;
                    case "PEEK_CARDS":
                    case 1:
                        message.action = 1;
                        break;
                    case "CALL_BLIND":
                    case 2:
                        message.action = 2;
                        break;
                    case "RAISE_BLIND":
                    case 3:
                        message.action = 3;
                        break;
                    case "CHAAL":
                    case 4:
                        message.action = 4;
                        break;
                    case "RAISE_CHAAL":
                    case 5:
                        message.action = 5;
                        break;
                    case "PACK_FOLD":
                    case 6:
                        message.action = 6;
                        break;
                    case "REQUEST_SIDESHOW":
                    case 7:
                        message.action = 7;
                        break;
                    case "RESPOND_SIDESHOW":
                    case 8:
                        message.action = 8;
                        break;
                    case "SHOW":
                    case 9:
                        message.action = 9;
                        break;
                    case "SET_CLIENT_SEED":
                    case 10:
                        message.action = 10;
                        break;
                    case "CHECK":
                    case 11:
                        message.action = 11;
                        break;
                    case "CALL":
                    case 12:
                        message.action = 12;
                        break;
                    case "BET":
                    case 13:
                        message.action = 13;
                        break;
                    case "RAISE":
                    case 14:
                        message.action = 14;
                        break;
                    case "ALL_IN":
                    case 15:
                        message.action = 15;
                        break;
                    case "BJ_HIT":
                    case 16:
                        message.action = 16;
                        break;
                    case "BJ_STAND":
                    case 17:
                        message.action = 17;
                        break;
                    case "BJ_DOUBLE_DOWN":
                    case 18:
                        message.action = 18;
                        break;
                    case "BJ_SPLIT":
                    case 19:
                        message.action = 19;
                        break;
                    case "BJ_INSURANCE":
                    case 20:
                        message.action = 20;
                        break;
                    case "BJ_DECLINE_INSURANCE":
                    case 21:
                        message.action = 21;
                        break;
                    case "BJ_PLACE_BET":
                    case 22:
                        message.action = 22;
                        break;
                    case "ROULETTE_PLACE_BET":
                    case 23:
                        message.action = 23;
                        break;
                    case "ROULETTE_CLEAR_BETS":
                    case 24:
                        message.action = 24;
                        break;
                    case "ROULETTE_SPIN":
                    case 25:
                        message.action = 25;
                        break;
                    case "BJ_SURRENDER":
                    case 26:
                        message.action = 26;
                        break;
                    }
                    if (object.amount != null)
                        if ($util.Long)
                            message.amount = $util.Long.fromValue(object.amount, false);
                        else if (typeof object.amount === "string")
                            message.amount = parseInt(object.amount, 10);
                        else if (typeof object.amount === "number")
                            message.amount = object.amount;
                        else if (typeof object.amount === "object")
                            message.amount = new $util.LongBits(object.amount.low >>> 0, object.amount.high >>> 0).toNumber();
                    if (object.acceptSideshow != null)
                        message.acceptSideshow = Boolean(object.acceptSideshow);
                    if (object.clientSeed != null)
                        message.clientSeed = String(object.clientSeed);
                    if (object.handIndex != null)
                        message.handIndex = object.handIndex >>> 0;
                    switch (object.rouletteBetType) {
                    default:
                        if (typeof object.rouletteBetType === "number") {
                            message.rouletteBetType = object.rouletteBetType;
                            break;
                        }
                        break;
                    case "ROULETTE_BET_UNSPECIFIED":
                    case 0:
                        message.rouletteBetType = 0;
                        break;
                    case "STRAIGHT":
                    case 1:
                        message.rouletteBetType = 1;
                        break;
                    case "SPLIT":
                    case 2:
                        message.rouletteBetType = 2;
                        break;
                    case "STREET":
                    case 3:
                        message.rouletteBetType = 3;
                        break;
                    case "CORNER":
                    case 4:
                        message.rouletteBetType = 4;
                        break;
                    case "RED":
                    case 5:
                        message.rouletteBetType = 5;
                        break;
                    case "BLACK":
                    case 6:
                        message.rouletteBetType = 6;
                        break;
                    case "ODD":
                    case 7:
                        message.rouletteBetType = 7;
                        break;
                    case "EVEN":
                    case 8:
                        message.rouletteBetType = 8;
                        break;
                    case "DOZEN_1":
                    case 9:
                        message.rouletteBetType = 9;
                        break;
                    case "DOZEN_2":
                    case 10:
                        message.rouletteBetType = 10;
                        break;
                    case "DOZEN_3":
                    case 11:
                        message.rouletteBetType = 11;
                        break;
                    case "COLUMN_1":
                    case 12:
                        message.rouletteBetType = 12;
                        break;
                    case "COLUMN_2":
                    case 13:
                        message.rouletteBetType = 13;
                        break;
                    case "COLUMN_3":
                    case 14:
                        message.rouletteBetType = 14;
                        break;
                    case "LOW_1_18":
                    case 15:
                        message.rouletteBetType = 15;
                        break;
                    case "HIGH_19_36":
                    case 16:
                        message.rouletteBetType = 16;
                        break;
                    }
                    if (object.rouletteNumbers) {
                        if (!Array.isArray(object.rouletteNumbers))
                            throw TypeError(".velvet_noir.table.v1.ReqTableAction.rouletteNumbers: array expected");
                        message.rouletteNumbers = [];
                        for (let i = 0; i < object.rouletteNumbers.length; ++i)
                            message.rouletteNumbers[i] = object.rouletteNumbers[i] >>> 0;
                    }
                    return message;
                };

                ReqTableAction.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.rouletteNumbers = [];
                    if (options.defaults) {
                        object.tableId = "";
                        object.handId = "";
                        object.action = options.enums === String ? "TABLE_ACTION_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.amount = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.amount = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.acceptSideshow = false;
                        object.clientSeed = "";
                        object.handIndex = 0;
                        object.rouletteBetType = options.enums === String ? "ROULETTE_BET_UNSPECIFIED" : 0;
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.action != null && Object.hasOwnProperty.call(message, "action"))
                        object.action = options.enums === String ? $root.velvet_noir.table.v1.TableActionType[message.action] === undefined ? message.action : $root.velvet_noir.table.v1.TableActionType[message.action] : message.action;
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.amount = typeof message.amount === "number" ? BigInt(message.amount) : $util.Long.fromBits(message.amount.low >>> 0, message.amount.high >>> 0, false).toBigInt();
                        else if (typeof message.amount === "number")
                            object.amount = options.longs === String ? String(message.amount) : message.amount;
                        else
                            object.amount = options.longs === String ? $util.Long.prototype.toString.call(message.amount) : options.longs === Number ? new $util.LongBits(message.amount.low >>> 0, message.amount.high >>> 0).toNumber() : message.amount;
                    if (message.acceptSideshow != null && Object.hasOwnProperty.call(message, "acceptSideshow"))
                        object.acceptSideshow = message.acceptSideshow;
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        object.clientSeed = message.clientSeed;
                    if (message.handIndex != null && Object.hasOwnProperty.call(message, "handIndex"))
                        object.handIndex = message.handIndex;
                    if (message.rouletteBetType != null && Object.hasOwnProperty.call(message, "rouletteBetType"))
                        object.rouletteBetType = options.enums === String ? $root.velvet_noir.table.v1.RouletteBetType[message.rouletteBetType] === undefined ? message.rouletteBetType : $root.velvet_noir.table.v1.RouletteBetType[message.rouletteBetType] : message.rouletteBetType;
                    if (message.rouletteNumbers && message.rouletteNumbers.length) {
                        object.rouletteNumbers = [];
                        for (let j = 0; j < message.rouletteNumbers.length; ++j)
                            object.rouletteNumbers[j] = message.rouletteNumbers[j];
                    }
                    return object;
                };

                ReqTableAction.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqTableAction.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqTableAction";
                };

                return ReqTableAction;
            })();

            v1.ReqLeaveSeat = (function() {

                function ReqLeaveSeat(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqLeaveSeat.prototype.tableId = "";

                ReqLeaveSeat.create = function create(properties) {
                    return new ReqLeaveSeat(properties);
                };

                ReqLeaveSeat.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    return writer;
                };

                ReqLeaveSeat.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqLeaveSeat();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqLeaveSeat.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    return null;
                };

                ReqLeaveSeat.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqLeaveSeat)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqLeaveSeat: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqLeaveSeat();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    return message;
                };

                ReqLeaveSeat.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults)
                        object.tableId = "";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    return object;
                };

                ReqLeaveSeat.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqLeaveSeat.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqLeaveSeat";
                };

                return ReqLeaveSeat;
            })();

            v1.ReqSpectateTable = (function() {

                function ReqSpectateTable(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqSpectateTable.prototype.tableId = "";

                ReqSpectateTable.create = function create(properties) {
                    return new ReqSpectateTable(properties);
                };

                ReqSpectateTable.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    return writer;
                };

                ReqSpectateTable.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqSpectateTable();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqSpectateTable.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    return null;
                };

                ReqSpectateTable.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqSpectateTable)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqSpectateTable: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqSpectateTable();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    return message;
                };

                ReqSpectateTable.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults)
                        object.tableId = "";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    return object;
                };

                ReqSpectateTable.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqSpectateTable.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqSpectateTable";
                };

                return ReqSpectateTable;
            })();

            v1.ReqSyncTable = (function() {

                function ReqSyncTable(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqSyncTable.prototype.tableId = "";

                ReqSyncTable.create = function create(properties) {
                    return new ReqSyncTable(properties);
                };

                ReqSyncTable.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    return writer;
                };

                ReqSyncTable.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqSyncTable();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqSyncTable.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    return null;
                };

                ReqSyncTable.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqSyncTable)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqSyncTable: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqSyncTable();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    return message;
                };

                ReqSyncTable.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults)
                        object.tableId = "";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    return object;
                };

                ReqSyncTable.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqSyncTable.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqSyncTable";
                };

                return ReqSyncTable;
            })();

            v1.ReqQueueTable = (function() {

                function ReqQueueTable(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqQueueTable.prototype.tableId = "";
                ReqQueueTable.prototype.preferredSeatIndex = 0;
                ReqQueueTable.prototype.hasPreferredSeat = false;

                ReqQueueTable.create = function create(properties) {
                    return new ReqQueueTable(properties);
                };

                ReqQueueTable.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.preferredSeatIndex != null && Object.hasOwnProperty.call(message, "preferredSeatIndex"))
                        writer.uint32(16).uint32(message.preferredSeatIndex);
                    if (message.hasPreferredSeat != null && Object.hasOwnProperty.call(message, "hasPreferredSeat"))
                        writer.uint32(24).bool(message.hasPreferredSeat);
                    return writer;
                };

                ReqQueueTable.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqQueueTable();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.preferredSeatIndex = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.hasPreferredSeat = reader.bool();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqQueueTable.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.preferredSeatIndex != null && Object.hasOwnProperty.call(message, "preferredSeatIndex"))
                        if (!$util.isInteger(message.preferredSeatIndex))
                            return "preferredSeatIndex: integer expected";
                    if (message.hasPreferredSeat != null && Object.hasOwnProperty.call(message, "hasPreferredSeat"))
                        if (typeof message.hasPreferredSeat !== "boolean")
                            return "hasPreferredSeat: boolean expected";
                    return null;
                };

                ReqQueueTable.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqQueueTable)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqQueueTable: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqQueueTable();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.preferredSeatIndex != null)
                        message.preferredSeatIndex = object.preferredSeatIndex >>> 0;
                    if (object.hasPreferredSeat != null)
                        message.hasPreferredSeat = Boolean(object.hasPreferredSeat);
                    return message;
                };

                ReqQueueTable.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.tableId = "";
                        object.preferredSeatIndex = 0;
                        object.hasPreferredSeat = false;
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.preferredSeatIndex != null && Object.hasOwnProperty.call(message, "preferredSeatIndex"))
                        object.preferredSeatIndex = message.preferredSeatIndex;
                    if (message.hasPreferredSeat != null && Object.hasOwnProperty.call(message, "hasPreferredSeat"))
                        object.hasPreferredSeat = message.hasPreferredSeat;
                    return object;
                };

                ReqQueueTable.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqQueueTable.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqQueueTable";
                };

                return ReqQueueTable;
            })();

            v1.ReqLeaveQueue = (function() {

                function ReqLeaveQueue(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqLeaveQueue.prototype.tableId = "";

                ReqLeaveQueue.create = function create(properties) {
                    return new ReqLeaveQueue(properties);
                };

                ReqLeaveQueue.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    return writer;
                };

                ReqLeaveQueue.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqLeaveQueue();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqLeaveQueue.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    return null;
                };

                ReqLeaveQueue.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqLeaveQueue)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqLeaveQueue: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqLeaveQueue();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    return message;
                };

                ReqLeaveQueue.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults)
                        object.tableId = "";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    return object;
                };

                ReqLeaveQueue.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqLeaveQueue.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqLeaveQueue";
                };

                return ReqLeaveQueue;
            })();

            v1.ReqSyncFloor = (function() {

                function ReqSyncFloor(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqSyncFloor.prototype.roomCode = "";
                ReqSyncFloor.prototype.avatarPreset = "";

                ReqSyncFloor.create = function create(properties) {
                    return new ReqSyncFloor(properties);
                };

                ReqSyncFloor.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        writer.uint32(10).string(message.roomCode);
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        writer.uint32(18).string(message.avatarPreset);
                    return writer;
                };

                ReqSyncFloor.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqSyncFloor();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.roomCode = reader.string();
                                break;
                            }
                        case 2: {
                                message.avatarPreset = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqSyncFloor.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        if (!$util.isString(message.roomCode))
                            return "roomCode: string expected";
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        if (!$util.isString(message.avatarPreset))
                            return "avatarPreset: string expected";
                    return null;
                };

                ReqSyncFloor.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqSyncFloor)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqSyncFloor: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqSyncFloor();
                    if (object.roomCode != null)
                        message.roomCode = String(object.roomCode);
                    if (object.avatarPreset != null)
                        message.avatarPreset = String(object.avatarPreset);
                    return message;
                };

                ReqSyncFloor.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.roomCode = "";
                        object.avatarPreset = "";
                    }
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        object.roomCode = message.roomCode;
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        object.avatarPreset = message.avatarPreset;
                    return object;
                };

                ReqSyncFloor.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqSyncFloor.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqSyncFloor";
                };

                return ReqSyncFloor;
            })();

            v1.ReqFloorEmote = (function() {

                function ReqFloorEmote(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqFloorEmote.prototype.emoteCode = "";
                ReqFloorEmote.prototype.tableId = "";
                ReqFloorEmote.prototype.message = "";

                ReqFloorEmote.create = function create(properties) {
                    return new ReqFloorEmote(properties);
                };

                ReqFloorEmote.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.emoteCode != null && Object.hasOwnProperty.call(message, "emoteCode"))
                        writer.uint32(10).string(message.emoteCode);
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(18).string(message.tableId);
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        writer.uint32(26).string(message.message);
                    return writer;
                };

                ReqFloorEmote.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqFloorEmote();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.emoteCode = reader.string();
                                break;
                            }
                        case 2: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 3: {
                                message.message = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqFloorEmote.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.emoteCode != null && Object.hasOwnProperty.call(message, "emoteCode"))
                        if (!$util.isString(message.emoteCode))
                            return "emoteCode: string expected";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        if (!$util.isString(message.message))
                            return "message: string expected";
                    return null;
                };

                ReqFloorEmote.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqFloorEmote)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqFloorEmote: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqFloorEmote();
                    if (object.emoteCode != null)
                        message.emoteCode = String(object.emoteCode);
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.message != null)
                        message.message = String(object.message);
                    return message;
                };

                ReqFloorEmote.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.emoteCode = "";
                        object.tableId = "";
                        object.message = "";
                    }
                    if (message.emoteCode != null && Object.hasOwnProperty.call(message, "emoteCode"))
                        object.emoteCode = message.emoteCode;
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        object.message = message.message;
                    return object;
                };

                ReqFloorEmote.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqFloorEmote.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqFloorEmote";
                };

                return ReqFloorEmote;
            })();

            v1.ReqShardHop = (function() {

                function ReqShardHop(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqShardHop.prototype.preferredGameType = 0;
                ReqShardHop.prototype.targetFloor = 0;

                ReqShardHop.create = function create(properties) {
                    return new ReqShardHop(properties);
                };

                ReqShardHop.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.preferredGameType != null && Object.hasOwnProperty.call(message, "preferredGameType"))
                        writer.uint32(8).int32(message.preferredGameType);
                    if (message.targetFloor != null && Object.hasOwnProperty.call(message, "targetFloor"))
                        writer.uint32(16).int32(message.targetFloor);
                    return writer;
                };

                ReqShardHop.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqShardHop();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.preferredGameType = reader.int32();
                                break;
                            }
                        case 2: {
                                message.targetFloor = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqShardHop.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.preferredGameType != null && Object.hasOwnProperty.call(message, "preferredGameType"))
                        switch (message.preferredGameType) {
                        default:
                            return "preferredGameType: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.targetFloor != null && Object.hasOwnProperty.call(message, "targetFloor"))
                        switch (message.targetFloor) {
                        default:
                            return "targetFloor: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    return null;
                };

                ReqShardHop.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqShardHop)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqShardHop: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqShardHop();
                    switch (object.preferredGameType) {
                    default:
                        if (typeof object.preferredGameType === "number") {
                            message.preferredGameType = object.preferredGameType;
                            break;
                        }
                        break;
                    case "GAME_TYPE_UNSPECIFIED":
                    case 0:
                        message.preferredGameType = 0;
                        break;
                    case "TEEN_PATTI":
                    case 1:
                        message.preferredGameType = 1;
                        break;
                    case "TEXAS_HOLDEM":
                    case 2:
                        message.preferredGameType = 2;
                        break;
                    case "BLACKJACK":
                    case 3:
                        message.preferredGameType = 3;
                        break;
                    case "ROULETTE":
                    case 4:
                        message.preferredGameType = 4;
                        break;
                    case "SLOTS":
                    case 5:
                        message.preferredGameType = 5;
                        break;
                    }
                    switch (object.targetFloor) {
                    default:
                        if (typeof object.targetFloor === "number") {
                            message.targetFloor = object.targetFloor;
                            break;
                        }
                        break;
                    case "FLOOR_UNSPECIFIED":
                    case 0:
                        message.targetFloor = 0;
                        break;
                    case "VELVET_PARLOR":
                    case 1:
                        message.targetFloor = 1;
                        break;
                    case "NEON_PIT":
                    case 2:
                        message.targetFloor = 2;
                        break;
                    case "CRIMSON_PENTHOUSE":
                    case 3:
                        message.targetFloor = 3;
                        break;
                    }
                    return message;
                };

                ReqShardHop.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.preferredGameType = options.enums === String ? "GAME_TYPE_UNSPECIFIED" : 0;
                        object.targetFloor = options.enums === String ? "FLOOR_UNSPECIFIED" : 0;
                    }
                    if (message.preferredGameType != null && Object.hasOwnProperty.call(message, "preferredGameType"))
                        object.preferredGameType = options.enums === String ? $root.velvet_noir.table.v1.GameType[message.preferredGameType] === undefined ? message.preferredGameType : $root.velvet_noir.table.v1.GameType[message.preferredGameType] : message.preferredGameType;
                    if (message.targetFloor != null && Object.hasOwnProperty.call(message, "targetFloor"))
                        object.targetFloor = options.enums === String ? $root.velvet_noir.table.v1.CasinoFloor[message.targetFloor] === undefined ? message.targetFloor : $root.velvet_noir.table.v1.CasinoFloor[message.targetFloor] : message.targetFloor;
                    return object;
                };

                ReqShardHop.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqShardHop.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqShardHop";
                };

                return ReqShardHop;
            })();

            v1.ReqCreatePrivateLobby = (function() {

                function ReqCreatePrivateLobby(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqCreatePrivateLobby.prototype.lobbyName = "";
                ReqCreatePrivateLobby.prototype.defaultTeenPattiVariant = 0;
                ReqCreatePrivateLobby.prototype.startingStack = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                ReqCreatePrivateLobby.prototype.turnTimerSeconds = 0;
                ReqCreatePrivateLobby.prototype.botsEnabled = false;
                ReqCreatePrivateLobby.prototype.useVipHostPass = false;

                ReqCreatePrivateLobby.create = function create(properties) {
                    return new ReqCreatePrivateLobby(properties);
                };

                ReqCreatePrivateLobby.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.lobbyName != null && Object.hasOwnProperty.call(message, "lobbyName"))
                        writer.uint32(10).string(message.lobbyName);
                    if (message.defaultTeenPattiVariant != null && Object.hasOwnProperty.call(message, "defaultTeenPattiVariant"))
                        writer.uint32(16).int32(message.defaultTeenPattiVariant);
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        writer.uint32(24).int64(message.startingStack);
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        writer.uint32(32).uint32(message.turnTimerSeconds);
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        writer.uint32(40).bool(message.botsEnabled);
                    if (message.useVipHostPass != null && Object.hasOwnProperty.call(message, "useVipHostPass"))
                        writer.uint32(48).bool(message.useVipHostPass);
                    return writer;
                };

                ReqCreatePrivateLobby.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqCreatePrivateLobby();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.lobbyName = reader.string();
                                break;
                            }
                        case 2: {
                                message.defaultTeenPattiVariant = reader.int32();
                                break;
                            }
                        case 3: {
                                message.startingStack = reader.int64();
                                break;
                            }
                        case 4: {
                                message.turnTimerSeconds = reader.uint32();
                                break;
                            }
                        case 5: {
                                message.botsEnabled = reader.bool();
                                break;
                            }
                        case 6: {
                                message.useVipHostPass = reader.bool();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqCreatePrivateLobby.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.lobbyName != null && Object.hasOwnProperty.call(message, "lobbyName"))
                        if (!$util.isString(message.lobbyName))
                            return "lobbyName: string expected";
                    if (message.defaultTeenPattiVariant != null && Object.hasOwnProperty.call(message, "defaultTeenPattiVariant"))
                        switch (message.defaultTeenPattiVariant) {
                        default:
                            return "defaultTeenPattiVariant: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        if (!$util.isInteger(message.startingStack) && !(message.startingStack && $util.isInteger(message.startingStack.low) && $util.isInteger(message.startingStack.high)))
                            return "startingStack: integer|Long expected";
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        if (!$util.isInteger(message.turnTimerSeconds))
                            return "turnTimerSeconds: integer expected";
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        if (typeof message.botsEnabled !== "boolean")
                            return "botsEnabled: boolean expected";
                    if (message.useVipHostPass != null && Object.hasOwnProperty.call(message, "useVipHostPass"))
                        if (typeof message.useVipHostPass !== "boolean")
                            return "useVipHostPass: boolean expected";
                    return null;
                };

                ReqCreatePrivateLobby.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqCreatePrivateLobby)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqCreatePrivateLobby: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqCreatePrivateLobby();
                    if (object.lobbyName != null)
                        message.lobbyName = String(object.lobbyName);
                    switch (object.defaultTeenPattiVariant) {
                    default:
                        if (typeof object.defaultTeenPattiVariant === "number") {
                            message.defaultTeenPattiVariant = object.defaultTeenPattiVariant;
                            break;
                        }
                        break;
                    case "TEEN_PATTI_VARIANT_UNSPECIFIED":
                    case 0:
                        message.defaultTeenPattiVariant = 0;
                        break;
                    case "CLASSIC":
                    case 1:
                        message.defaultTeenPattiVariant = 1;
                        break;
                    case "MUFLIS":
                    case 2:
                        message.defaultTeenPattiVariant = 2;
                        break;
                    case "AK47":
                    case 3:
                        message.defaultTeenPattiVariant = 3;
                        break;
                    case "NINE_NINE_NINE":
                    case 4:
                        message.defaultTeenPattiVariant = 4;
                        break;
                    case "HUKAM":
                    case 5:
                        message.defaultTeenPattiVariant = 5;
                        break;
                    }
                    if (object.startingStack != null)
                        if ($util.Long)
                            message.startingStack = $util.Long.fromValue(object.startingStack, false);
                        else if (typeof object.startingStack === "string")
                            message.startingStack = parseInt(object.startingStack, 10);
                        else if (typeof object.startingStack === "number")
                            message.startingStack = object.startingStack;
                        else if (typeof object.startingStack === "object")
                            message.startingStack = new $util.LongBits(object.startingStack.low >>> 0, object.startingStack.high >>> 0).toNumber();
                    if (object.turnTimerSeconds != null)
                        message.turnTimerSeconds = object.turnTimerSeconds >>> 0;
                    if (object.botsEnabled != null)
                        message.botsEnabled = Boolean(object.botsEnabled);
                    if (object.useVipHostPass != null)
                        message.useVipHostPass = Boolean(object.useVipHostPass);
                    return message;
                };

                ReqCreatePrivateLobby.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.lobbyName = "";
                        object.defaultTeenPattiVariant = options.enums === String ? "TEEN_PATTI_VARIANT_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.startingStack = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.startingStack = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.turnTimerSeconds = 0;
                        object.botsEnabled = false;
                        object.useVipHostPass = false;
                    }
                    if (message.lobbyName != null && Object.hasOwnProperty.call(message, "lobbyName"))
                        object.lobbyName = message.lobbyName;
                    if (message.defaultTeenPattiVariant != null && Object.hasOwnProperty.call(message, "defaultTeenPattiVariant"))
                        object.defaultTeenPattiVariant = options.enums === String ? $root.velvet_noir.table.v1.TeenPattiVariant[message.defaultTeenPattiVariant] === undefined ? message.defaultTeenPattiVariant : $root.velvet_noir.table.v1.TeenPattiVariant[message.defaultTeenPattiVariant] : message.defaultTeenPattiVariant;
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.startingStack = typeof message.startingStack === "number" ? BigInt(message.startingStack) : $util.Long.fromBits(message.startingStack.low >>> 0, message.startingStack.high >>> 0, false).toBigInt();
                        else if (typeof message.startingStack === "number")
                            object.startingStack = options.longs === String ? String(message.startingStack) : message.startingStack;
                        else
                            object.startingStack = options.longs === String ? $util.Long.prototype.toString.call(message.startingStack) : options.longs === Number ? new $util.LongBits(message.startingStack.low >>> 0, message.startingStack.high >>> 0).toNumber() : message.startingStack;
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        object.turnTimerSeconds = message.turnTimerSeconds;
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        object.botsEnabled = message.botsEnabled;
                    if (message.useVipHostPass != null && Object.hasOwnProperty.call(message, "useVipHostPass"))
                        object.useVipHostPass = message.useVipHostPass;
                    return object;
                };

                ReqCreatePrivateLobby.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqCreatePrivateLobby.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqCreatePrivateLobby";
                };

                return ReqCreatePrivateLobby;
            })();

            v1.ReqJoinPrivateLobby = (function() {

                function ReqJoinPrivateLobby(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqJoinPrivateLobby.prototype.roomCode = "";

                ReqJoinPrivateLobby.create = function create(properties) {
                    return new ReqJoinPrivateLobby(properties);
                };

                ReqJoinPrivateLobby.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        writer.uint32(10).string(message.roomCode);
                    return writer;
                };

                ReqJoinPrivateLobby.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqJoinPrivateLobby();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.roomCode = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqJoinPrivateLobby.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        if (!$util.isString(message.roomCode))
                            return "roomCode: string expected";
                    return null;
                };

                ReqJoinPrivateLobby.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqJoinPrivateLobby)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqJoinPrivateLobby: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqJoinPrivateLobby();
                    if (object.roomCode != null)
                        message.roomCode = String(object.roomCode);
                    return message;
                };

                ReqJoinPrivateLobby.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults)
                        object.roomCode = "";
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        object.roomCode = message.roomCode;
                    return object;
                };

                ReqJoinPrivateLobby.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqJoinPrivateLobby.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqJoinPrivateLobby";
                };

                return ReqJoinPrivateLobby;
            })();

            v1.ReqUpdateLobbyConfig = (function() {

                function ReqUpdateLobbyConfig(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqUpdateLobbyConfig.prototype.roomCode = "";
                ReqUpdateLobbyConfig.prototype.teenPattiVariant = 0;
                ReqUpdateLobbyConfig.prototype.startingStack = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                ReqUpdateLobbyConfig.prototype.turnTimerSeconds = 0;
                ReqUpdateLobbyConfig.prototype.botsEnabled = false;
                ReqUpdateLobbyConfig.prototype.tableId = "";

                ReqUpdateLobbyConfig.create = function create(properties) {
                    return new ReqUpdateLobbyConfig(properties);
                };

                ReqUpdateLobbyConfig.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        writer.uint32(10).string(message.roomCode);
                    if (message.teenPattiVariant != null && Object.hasOwnProperty.call(message, "teenPattiVariant"))
                        writer.uint32(16).int32(message.teenPattiVariant);
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        writer.uint32(24).int64(message.startingStack);
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        writer.uint32(32).uint32(message.turnTimerSeconds);
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        writer.uint32(40).bool(message.botsEnabled);
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(50).string(message.tableId);
                    return writer;
                };

                ReqUpdateLobbyConfig.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqUpdateLobbyConfig();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.roomCode = reader.string();
                                break;
                            }
                        case 2: {
                                message.teenPattiVariant = reader.int32();
                                break;
                            }
                        case 3: {
                                message.startingStack = reader.int64();
                                break;
                            }
                        case 4: {
                                message.turnTimerSeconds = reader.uint32();
                                break;
                            }
                        case 5: {
                                message.botsEnabled = reader.bool();
                                break;
                            }
                        case 6: {
                                message.tableId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqUpdateLobbyConfig.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        if (!$util.isString(message.roomCode))
                            return "roomCode: string expected";
                    if (message.teenPattiVariant != null && Object.hasOwnProperty.call(message, "teenPattiVariant"))
                        switch (message.teenPattiVariant) {
                        default:
                            return "teenPattiVariant: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        if (!$util.isInteger(message.startingStack) && !(message.startingStack && $util.isInteger(message.startingStack.low) && $util.isInteger(message.startingStack.high)))
                            return "startingStack: integer|Long expected";
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        if (!$util.isInteger(message.turnTimerSeconds))
                            return "turnTimerSeconds: integer expected";
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        if (typeof message.botsEnabled !== "boolean")
                            return "botsEnabled: boolean expected";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    return null;
                };

                ReqUpdateLobbyConfig.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqUpdateLobbyConfig)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqUpdateLobbyConfig: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqUpdateLobbyConfig();
                    if (object.roomCode != null)
                        message.roomCode = String(object.roomCode);
                    switch (object.teenPattiVariant) {
                    default:
                        if (typeof object.teenPattiVariant === "number") {
                            message.teenPattiVariant = object.teenPattiVariant;
                            break;
                        }
                        break;
                    case "TEEN_PATTI_VARIANT_UNSPECIFIED":
                    case 0:
                        message.teenPattiVariant = 0;
                        break;
                    case "CLASSIC":
                    case 1:
                        message.teenPattiVariant = 1;
                        break;
                    case "MUFLIS":
                    case 2:
                        message.teenPattiVariant = 2;
                        break;
                    case "AK47":
                    case 3:
                        message.teenPattiVariant = 3;
                        break;
                    case "NINE_NINE_NINE":
                    case 4:
                        message.teenPattiVariant = 4;
                        break;
                    case "HUKAM":
                    case 5:
                        message.teenPattiVariant = 5;
                        break;
                    }
                    if (object.startingStack != null)
                        if ($util.Long)
                            message.startingStack = $util.Long.fromValue(object.startingStack, false);
                        else if (typeof object.startingStack === "string")
                            message.startingStack = parseInt(object.startingStack, 10);
                        else if (typeof object.startingStack === "number")
                            message.startingStack = object.startingStack;
                        else if (typeof object.startingStack === "object")
                            message.startingStack = new $util.LongBits(object.startingStack.low >>> 0, object.startingStack.high >>> 0).toNumber();
                    if (object.turnTimerSeconds != null)
                        message.turnTimerSeconds = object.turnTimerSeconds >>> 0;
                    if (object.botsEnabled != null)
                        message.botsEnabled = Boolean(object.botsEnabled);
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    return message;
                };

                ReqUpdateLobbyConfig.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.roomCode = "";
                        object.teenPattiVariant = options.enums === String ? "TEEN_PATTI_VARIANT_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.startingStack = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.startingStack = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.turnTimerSeconds = 0;
                        object.botsEnabled = false;
                        object.tableId = "";
                    }
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        object.roomCode = message.roomCode;
                    if (message.teenPattiVariant != null && Object.hasOwnProperty.call(message, "teenPattiVariant"))
                        object.teenPattiVariant = options.enums === String ? $root.velvet_noir.table.v1.TeenPattiVariant[message.teenPattiVariant] === undefined ? message.teenPattiVariant : $root.velvet_noir.table.v1.TeenPattiVariant[message.teenPattiVariant] : message.teenPattiVariant;
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.startingStack = typeof message.startingStack === "number" ? BigInt(message.startingStack) : $util.Long.fromBits(message.startingStack.low >>> 0, message.startingStack.high >>> 0, false).toBigInt();
                        else if (typeof message.startingStack === "number")
                            object.startingStack = options.longs === String ? String(message.startingStack) : message.startingStack;
                        else
                            object.startingStack = options.longs === String ? $util.Long.prototype.toString.call(message.startingStack) : options.longs === Number ? new $util.LongBits(message.startingStack.low >>> 0, message.startingStack.high >>> 0).toNumber() : message.startingStack;
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        object.turnTimerSeconds = message.turnTimerSeconds;
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        object.botsEnabled = message.botsEnabled;
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    return object;
                };

                ReqUpdateLobbyConfig.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqUpdateLobbyConfig.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqUpdateLobbyConfig";
                };

                return ReqUpdateLobbyConfig;
            })();

            v1.ReqSpectatorReaction = (function() {

                function ReqSpectatorReaction(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqSpectatorReaction.prototype.tableId = "";
                ReqSpectatorReaction.prototype.reactionCode = "";

                ReqSpectatorReaction.create = function create(properties) {
                    return new ReqSpectatorReaction(properties);
                };

                ReqSpectatorReaction.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.reactionCode != null && Object.hasOwnProperty.call(message, "reactionCode"))
                        writer.uint32(18).string(message.reactionCode);
                    return writer;
                };

                ReqSpectatorReaction.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqSpectatorReaction();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.reactionCode = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqSpectatorReaction.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.reactionCode != null && Object.hasOwnProperty.call(message, "reactionCode"))
                        if (!$util.isString(message.reactionCode))
                            return "reactionCode: string expected";
                    return null;
                };

                ReqSpectatorReaction.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqSpectatorReaction)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqSpectatorReaction: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqSpectatorReaction();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.reactionCode != null)
                        message.reactionCode = String(object.reactionCode);
                    return message;
                };

                ReqSpectatorReaction.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.tableId = "";
                        object.reactionCode = "";
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.reactionCode != null && Object.hasOwnProperty.call(message, "reactionCode"))
                        object.reactionCode = message.reactionCode;
                    return object;
                };

                ReqSpectatorReaction.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqSpectatorReaction.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqSpectatorReaction";
                };

                return ReqSpectatorReaction;
            })();

            v1.ReqEquipCosmetic = (function() {

                function ReqEquipCosmetic(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqEquipCosmetic.prototype.slot = 0;
                ReqEquipCosmetic.prototype.itemId = "";

                ReqEquipCosmetic.create = function create(properties) {
                    return new ReqEquipCosmetic(properties);
                };

                ReqEquipCosmetic.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.slot != null && Object.hasOwnProperty.call(message, "slot"))
                        writer.uint32(8).int32(message.slot);
                    if (message.itemId != null && Object.hasOwnProperty.call(message, "itemId"))
                        writer.uint32(18).string(message.itemId);
                    return writer;
                };

                ReqEquipCosmetic.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqEquipCosmetic();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.slot = reader.int32();
                                break;
                            }
                        case 2: {
                                message.itemId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqEquipCosmetic.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.slot != null && Object.hasOwnProperty.call(message, "slot"))
                        switch (message.slot) {
                        default:
                            return "slot: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.itemId != null && Object.hasOwnProperty.call(message, "itemId"))
                        if (!$util.isString(message.itemId))
                            return "itemId: string expected";
                    return null;
                };

                ReqEquipCosmetic.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqEquipCosmetic)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqEquipCosmetic: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqEquipCosmetic();
                    switch (object.slot) {
                    default:
                        if (typeof object.slot === "number") {
                            message.slot = object.slot;
                            break;
                        }
                        break;
                    case "COSMETIC_SLOT_UNSPECIFIED":
                    case 0:
                        message.slot = 0;
                        break;
                    case "SUIT_JACKET":
                    case 1:
                        message.slot = 1;
                        break;
                    case "WRISTWEAR":
                    case 2:
                        message.slot = 2;
                        break;
                    case "JEWELRY_RING":
                    case 3:
                        message.slot = 3;
                        break;
                    case "TABLE_PROP":
                    case 4:
                        message.slot = 4;
                        break;
                    case "CARD_BACK":
                    case 5:
                        message.slot = 5;
                        break;
                    }
                    if (object.itemId != null)
                        message.itemId = String(object.itemId);
                    return message;
                };

                ReqEquipCosmetic.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.slot = options.enums === String ? "COSMETIC_SLOT_UNSPECIFIED" : 0;
                        object.itemId = "";
                    }
                    if (message.slot != null && Object.hasOwnProperty.call(message, "slot"))
                        object.slot = options.enums === String ? $root.velvet_noir.table.v1.CosmeticSlot[message.slot] === undefined ? message.slot : $root.velvet_noir.table.v1.CosmeticSlot[message.slot] : message.slot;
                    if (message.itemId != null && Object.hasOwnProperty.call(message, "itemId"))
                        object.itemId = message.itemId;
                    return object;
                };

                ReqEquipCosmetic.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqEquipCosmetic.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqEquipCosmetic";
                };

                return ReqEquipCosmetic;
            })();

            v1.ReqClaimMission = (function() {

                function ReqClaimMission(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqClaimMission.prototype.missionId = "";

                ReqClaimMission.create = function create(properties) {
                    return new ReqClaimMission(properties);
                };

                ReqClaimMission.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.missionId != null && Object.hasOwnProperty.call(message, "missionId"))
                        writer.uint32(10).string(message.missionId);
                    return writer;
                };

                ReqClaimMission.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqClaimMission();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.missionId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqClaimMission.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.missionId != null && Object.hasOwnProperty.call(message, "missionId"))
                        if (!$util.isString(message.missionId))
                            return "missionId: string expected";
                    return null;
                };

                ReqClaimMission.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqClaimMission)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqClaimMission: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqClaimMission();
                    if (object.missionId != null)
                        message.missionId = String(object.missionId);
                    return message;
                };

                ReqClaimMission.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults)
                        object.missionId = "";
                    if (message.missionId != null && Object.hasOwnProperty.call(message, "missionId"))
                        object.missionId = message.missionId;
                    return object;
                };

                ReqClaimMission.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqClaimMission.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqClaimMission";
                };

                return ReqClaimMission;
            })();

            v1.ReqOrderTableService = (function() {

                function ReqOrderTableService(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqOrderTableService.prototype.tableId = "";
                ReqOrderTableService.prototype.item = 0;

                ReqOrderTableService.create = function create(properties) {
                    return new ReqOrderTableService(properties);
                };

                ReqOrderTableService.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.item != null && Object.hasOwnProperty.call(message, "item"))
                        writer.uint32(16).int32(message.item);
                    return writer;
                };

                ReqOrderTableService.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqOrderTableService();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.item = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqOrderTableService.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.item != null && Object.hasOwnProperty.call(message, "item"))
                        switch (message.item) {
                        default:
                            return "item: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    return null;
                };

                ReqOrderTableService.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqOrderTableService)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqOrderTableService: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqOrderTableService();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    switch (object.item) {
                    default:
                        if (typeof object.item === "number") {
                            message.item = object.item;
                            break;
                        }
                        break;
                    case "TABLE_SERVICE_UNSPECIFIED":
                    case 0:
                        message.item = 0;
                        break;
                    case "VINTAGE_CHAMPAGNE":
                    case 1:
                        message.item = 1;
                        break;
                    case "ESPRESSO_CUP":
                    case 2:
                        message.item = 2;
                        break;
                    case "HAVANA_CIGAR":
                    case 3:
                        message.item = 3;
                        break;
                    }
                    return message;
                };

                ReqOrderTableService.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.tableId = "";
                        object.item = options.enums === String ? "TABLE_SERVICE_UNSPECIFIED" : 0;
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.item != null && Object.hasOwnProperty.call(message, "item"))
                        object.item = options.enums === String ? $root.velvet_noir.table.v1.TableServiceItem[message.item] === undefined ? message.item : $root.velvet_noir.table.v1.TableServiceItem[message.item] : message.item;
                    return object;
                };

                ReqOrderTableService.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqOrderTableService.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqOrderTableService";
                };

                return ReqOrderTableService;
            })();

            v1.ReqChangeFloor = (function() {

                function ReqChangeFloor(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqChangeFloor.prototype.targetFloor = 0;

                ReqChangeFloor.create = function create(properties) {
                    return new ReqChangeFloor(properties);
                };

                ReqChangeFloor.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.targetFloor != null && Object.hasOwnProperty.call(message, "targetFloor"))
                        writer.uint32(8).int32(message.targetFloor);
                    return writer;
                };

                ReqChangeFloor.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqChangeFloor();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.targetFloor = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqChangeFloor.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.targetFloor != null && Object.hasOwnProperty.call(message, "targetFloor"))
                        switch (message.targetFloor) {
                        default:
                            return "targetFloor: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    return null;
                };

                ReqChangeFloor.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqChangeFloor)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqChangeFloor: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqChangeFloor();
                    switch (object.targetFloor) {
                    default:
                        if (typeof object.targetFloor === "number") {
                            message.targetFloor = object.targetFloor;
                            break;
                        }
                        break;
                    case "FLOOR_UNSPECIFIED":
                    case 0:
                        message.targetFloor = 0;
                        break;
                    case "VELVET_PARLOR":
                    case 1:
                        message.targetFloor = 1;
                        break;
                    case "NEON_PIT":
                    case 2:
                        message.targetFloor = 2;
                        break;
                    case "CRIMSON_PENTHOUSE":
                    case 3:
                        message.targetFloor = 3;
                        break;
                    }
                    return message;
                };

                ReqChangeFloor.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults)
                        object.targetFloor = options.enums === String ? "FLOOR_UNSPECIFIED" : 0;
                    if (message.targetFloor != null && Object.hasOwnProperty.call(message, "targetFloor"))
                        object.targetFloor = options.enums === String ? $root.velvet_noir.table.v1.CasinoFloor[message.targetFloor] === undefined ? message.targetFloor : $root.velvet_noir.table.v1.CasinoFloor[message.targetFloor] : message.targetFloor;
                    return object;
                };

                ReqChangeFloor.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqChangeFloor.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqChangeFloor";
                };

                return ReqChangeFloor;
            })();

            v1.ReqSlotSpin = (function() {

                function ReqSlotSpin(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ReqSlotSpin.prototype.machineId = "";
                ReqSlotSpin.prototype.betAmount = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                ReqSlotSpin.prototype.useFreeSpin = false;
                ReqSlotSpin.prototype.clientSeed = "";

                ReqSlotSpin.create = function create(properties) {
                    return new ReqSlotSpin(properties);
                };

                ReqSlotSpin.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.machineId != null && Object.hasOwnProperty.call(message, "machineId"))
                        writer.uint32(10).string(message.machineId);
                    if (message.betAmount != null && Object.hasOwnProperty.call(message, "betAmount"))
                        writer.uint32(16).int64(message.betAmount);
                    if (message.useFreeSpin != null && Object.hasOwnProperty.call(message, "useFreeSpin"))
                        writer.uint32(24).bool(message.useFreeSpin);
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        writer.uint32(34).string(message.clientSeed);
                    return writer;
                };

                ReqSlotSpin.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ReqSlotSpin();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.machineId = reader.string();
                                break;
                            }
                        case 2: {
                                message.betAmount = reader.int64();
                                break;
                            }
                        case 3: {
                                message.useFreeSpin = reader.bool();
                                break;
                            }
                        case 4: {
                                message.clientSeed = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ReqSlotSpin.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.machineId != null && Object.hasOwnProperty.call(message, "machineId"))
                        if (!$util.isString(message.machineId))
                            return "machineId: string expected";
                    if (message.betAmount != null && Object.hasOwnProperty.call(message, "betAmount"))
                        if (!$util.isInteger(message.betAmount) && !(message.betAmount && $util.isInteger(message.betAmount.low) && $util.isInteger(message.betAmount.high)))
                            return "betAmount: integer|Long expected";
                    if (message.useFreeSpin != null && Object.hasOwnProperty.call(message, "useFreeSpin"))
                        if (typeof message.useFreeSpin !== "boolean")
                            return "useFreeSpin: boolean expected";
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        if (!$util.isString(message.clientSeed))
                            return "clientSeed: string expected";
                    return null;
                };

                ReqSlotSpin.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ReqSlotSpin)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ReqSlotSpin: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ReqSlotSpin();
                    if (object.machineId != null)
                        message.machineId = String(object.machineId);
                    if (object.betAmount != null)
                        if ($util.Long)
                            message.betAmount = $util.Long.fromValue(object.betAmount, false);
                        else if (typeof object.betAmount === "string")
                            message.betAmount = parseInt(object.betAmount, 10);
                        else if (typeof object.betAmount === "number")
                            message.betAmount = object.betAmount;
                        else if (typeof object.betAmount === "object")
                            message.betAmount = new $util.LongBits(object.betAmount.low >>> 0, object.betAmount.high >>> 0).toNumber();
                    if (object.useFreeSpin != null)
                        message.useFreeSpin = Boolean(object.useFreeSpin);
                    if (object.clientSeed != null)
                        message.clientSeed = String(object.clientSeed);
                    return message;
                };

                ReqSlotSpin.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.machineId = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.betAmount = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.betAmount = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.useFreeSpin = false;
                        object.clientSeed = "";
                    }
                    if (message.machineId != null && Object.hasOwnProperty.call(message, "machineId"))
                        object.machineId = message.machineId;
                    if (message.betAmount != null && Object.hasOwnProperty.call(message, "betAmount"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.betAmount = typeof message.betAmount === "number" ? BigInt(message.betAmount) : $util.Long.fromBits(message.betAmount.low >>> 0, message.betAmount.high >>> 0, false).toBigInt();
                        else if (typeof message.betAmount === "number")
                            object.betAmount = options.longs === String ? String(message.betAmount) : message.betAmount;
                        else
                            object.betAmount = options.longs === String ? $util.Long.prototype.toString.call(message.betAmount) : options.longs === Number ? new $util.LongBits(message.betAmount.low >>> 0, message.betAmount.high >>> 0).toNumber() : message.betAmount;
                    if (message.useFreeSpin != null && Object.hasOwnProperty.call(message, "useFreeSpin"))
                        object.useFreeSpin = message.useFreeSpin;
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        object.clientSeed = message.clientSeed;
                    return object;
                };

                ReqSlotSpin.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ReqSlotSpin.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ReqSlotSpin";
                };

                return ReqSlotSpin;
            })();

            v1.ClientPacket = (function() {

                function ClientPacket(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ClientPacket.prototype.packetId = "";
                ClientPacket.prototype.intentType = 0;
                ClientPacket.prototype.clientTimestampMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                ClientPacket.prototype.reqSitAtSeat = null;
                ClientPacket.prototype.reqTableAction = null;
                ClientPacket.prototype.reqLeaveSeat = null;
                ClientPacket.prototype.reqSpectateTable = null;
                ClientPacket.prototype.reqSyncTable = null;
                ClientPacket.prototype.reqQueueTable = null;
                ClientPacket.prototype.reqLeaveQueue = null;
                ClientPacket.prototype.reqSyncFloor = null;
                ClientPacket.prototype.reqFloorEmote = null;
                ClientPacket.prototype.reqShardHop = null;
                ClientPacket.prototype.reqCreatePrivateLobby = null;
                ClientPacket.prototype.reqJoinPrivateLobby = null;
                ClientPacket.prototype.reqUpdateLobbyConfig = null;
                ClientPacket.prototype.reqSpectatorReaction = null;
                ClientPacket.prototype.reqEquipCosmetic = null;
                ClientPacket.prototype.reqClaimMission = null;
                ClientPacket.prototype.reqOrderTableService = null;
                ClientPacket.prototype.reqChangeFloor = null;
                ClientPacket.prototype.reqSlotSpin = null;

                let $oneOfFields;

                Object.defineProperty(ClientPacket.prototype, "payload", {
                    get: $util.oneOfGetter($oneOfFields = ["reqSitAtSeat", "reqTableAction", "reqLeaveSeat", "reqSpectateTable", "reqSyncTable", "reqQueueTable", "reqLeaveQueue", "reqSyncFloor", "reqFloorEmote", "reqShardHop", "reqCreatePrivateLobby", "reqJoinPrivateLobby", "reqUpdateLobbyConfig", "reqSpectatorReaction", "reqEquipCosmetic", "reqClaimMission", "reqOrderTableService", "reqChangeFloor", "reqSlotSpin"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                ClientPacket.create = function create(properties) {
                    return new ClientPacket(properties);
                };

                ClientPacket.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        writer.uint32(10).string(message.packetId);
                    if (message.intentType != null && Object.hasOwnProperty.call(message, "intentType"))
                        writer.uint32(16).int32(message.intentType);
                    if (message.clientTimestampMs != null && Object.hasOwnProperty.call(message, "clientTimestampMs"))
                        writer.uint32(24).int64(message.clientTimestampMs);
                    if (message.reqSitAtSeat != null && Object.hasOwnProperty.call(message, "reqSitAtSeat"))
                        $root.velvet_noir.table.v1.ReqSitAtSeat.encode(message.reqSitAtSeat, writer.uint32(82).fork(), q + 1).ldelim();
                    if (message.reqTableAction != null && Object.hasOwnProperty.call(message, "reqTableAction"))
                        $root.velvet_noir.table.v1.ReqTableAction.encode(message.reqTableAction, writer.uint32(90).fork(), q + 1).ldelim();
                    if (message.reqLeaveSeat != null && Object.hasOwnProperty.call(message, "reqLeaveSeat"))
                        $root.velvet_noir.table.v1.ReqLeaveSeat.encode(message.reqLeaveSeat, writer.uint32(98).fork(), q + 1).ldelim();
                    if (message.reqSpectateTable != null && Object.hasOwnProperty.call(message, "reqSpectateTable"))
                        $root.velvet_noir.table.v1.ReqSpectateTable.encode(message.reqSpectateTable, writer.uint32(106).fork(), q + 1).ldelim();
                    if (message.reqSyncTable != null && Object.hasOwnProperty.call(message, "reqSyncTable"))
                        $root.velvet_noir.table.v1.ReqSyncTable.encode(message.reqSyncTable, writer.uint32(114).fork(), q + 1).ldelim();
                    if (message.reqQueueTable != null && Object.hasOwnProperty.call(message, "reqQueueTable"))
                        $root.velvet_noir.table.v1.ReqQueueTable.encode(message.reqQueueTable, writer.uint32(122).fork(), q + 1).ldelim();
                    if (message.reqLeaveQueue != null && Object.hasOwnProperty.call(message, "reqLeaveQueue"))
                        $root.velvet_noir.table.v1.ReqLeaveQueue.encode(message.reqLeaveQueue, writer.uint32(130).fork(), q + 1).ldelim();
                    if (message.reqSyncFloor != null && Object.hasOwnProperty.call(message, "reqSyncFloor"))
                        $root.velvet_noir.table.v1.ReqSyncFloor.encode(message.reqSyncFloor, writer.uint32(138).fork(), q + 1).ldelim();
                    if (message.reqFloorEmote != null && Object.hasOwnProperty.call(message, "reqFloorEmote"))
                        $root.velvet_noir.table.v1.ReqFloorEmote.encode(message.reqFloorEmote, writer.uint32(146).fork(), q + 1).ldelim();
                    if (message.reqShardHop != null && Object.hasOwnProperty.call(message, "reqShardHop"))
                        $root.velvet_noir.table.v1.ReqShardHop.encode(message.reqShardHop, writer.uint32(154).fork(), q + 1).ldelim();
                    if (message.reqCreatePrivateLobby != null && Object.hasOwnProperty.call(message, "reqCreatePrivateLobby"))
                        $root.velvet_noir.table.v1.ReqCreatePrivateLobby.encode(message.reqCreatePrivateLobby, writer.uint32(162).fork(), q + 1).ldelim();
                    if (message.reqJoinPrivateLobby != null && Object.hasOwnProperty.call(message, "reqJoinPrivateLobby"))
                        $root.velvet_noir.table.v1.ReqJoinPrivateLobby.encode(message.reqJoinPrivateLobby, writer.uint32(170).fork(), q + 1).ldelim();
                    if (message.reqUpdateLobbyConfig != null && Object.hasOwnProperty.call(message, "reqUpdateLobbyConfig"))
                        $root.velvet_noir.table.v1.ReqUpdateLobbyConfig.encode(message.reqUpdateLobbyConfig, writer.uint32(178).fork(), q + 1).ldelim();
                    if (message.reqSpectatorReaction != null && Object.hasOwnProperty.call(message, "reqSpectatorReaction"))
                        $root.velvet_noir.table.v1.ReqSpectatorReaction.encode(message.reqSpectatorReaction, writer.uint32(186).fork(), q + 1).ldelim();
                    if (message.reqEquipCosmetic != null && Object.hasOwnProperty.call(message, "reqEquipCosmetic"))
                        $root.velvet_noir.table.v1.ReqEquipCosmetic.encode(message.reqEquipCosmetic, writer.uint32(194).fork(), q + 1).ldelim();
                    if (message.reqClaimMission != null && Object.hasOwnProperty.call(message, "reqClaimMission"))
                        $root.velvet_noir.table.v1.ReqClaimMission.encode(message.reqClaimMission, writer.uint32(202).fork(), q + 1).ldelim();
                    if (message.reqOrderTableService != null && Object.hasOwnProperty.call(message, "reqOrderTableService"))
                        $root.velvet_noir.table.v1.ReqOrderTableService.encode(message.reqOrderTableService, writer.uint32(210).fork(), q + 1).ldelim();
                    if (message.reqChangeFloor != null && Object.hasOwnProperty.call(message, "reqChangeFloor"))
                        $root.velvet_noir.table.v1.ReqChangeFloor.encode(message.reqChangeFloor, writer.uint32(218).fork(), q + 1).ldelim();
                    if (message.reqSlotSpin != null && Object.hasOwnProperty.call(message, "reqSlotSpin"))
                        $root.velvet_noir.table.v1.ReqSlotSpin.encode(message.reqSlotSpin, writer.uint32(226).fork(), q + 1).ldelim();
                    return writer;
                };

                ClientPacket.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ClientPacket();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.packetId = reader.string();
                                break;
                            }
                        case 2: {
                                message.intentType = reader.int32();
                                break;
                            }
                        case 3: {
                                message.clientTimestampMs = reader.int64();
                                break;
                            }
                        case 10: {
                                message.reqSitAtSeat = $root.velvet_noir.table.v1.ReqSitAtSeat.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 11: {
                                message.reqTableAction = $root.velvet_noir.table.v1.ReqTableAction.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 12: {
                                message.reqLeaveSeat = $root.velvet_noir.table.v1.ReqLeaveSeat.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 13: {
                                message.reqSpectateTable = $root.velvet_noir.table.v1.ReqSpectateTable.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 14: {
                                message.reqSyncTable = $root.velvet_noir.table.v1.ReqSyncTable.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 15: {
                                message.reqQueueTable = $root.velvet_noir.table.v1.ReqQueueTable.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 16: {
                                message.reqLeaveQueue = $root.velvet_noir.table.v1.ReqLeaveQueue.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 17: {
                                message.reqSyncFloor = $root.velvet_noir.table.v1.ReqSyncFloor.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 18: {
                                message.reqFloorEmote = $root.velvet_noir.table.v1.ReqFloorEmote.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 19: {
                                message.reqShardHop = $root.velvet_noir.table.v1.ReqShardHop.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 20: {
                                message.reqCreatePrivateLobby = $root.velvet_noir.table.v1.ReqCreatePrivateLobby.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 21: {
                                message.reqJoinPrivateLobby = $root.velvet_noir.table.v1.ReqJoinPrivateLobby.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 22: {
                                message.reqUpdateLobbyConfig = $root.velvet_noir.table.v1.ReqUpdateLobbyConfig.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 23: {
                                message.reqSpectatorReaction = $root.velvet_noir.table.v1.ReqSpectatorReaction.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 24: {
                                message.reqEquipCosmetic = $root.velvet_noir.table.v1.ReqEquipCosmetic.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 25: {
                                message.reqClaimMission = $root.velvet_noir.table.v1.ReqClaimMission.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 26: {
                                message.reqOrderTableService = $root.velvet_noir.table.v1.ReqOrderTableService.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 27: {
                                message.reqChangeFloor = $root.velvet_noir.table.v1.ReqChangeFloor.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 28: {
                                message.reqSlotSpin = $root.velvet_noir.table.v1.ReqSlotSpin.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ClientPacket.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    let properties = {};
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        if (!$util.isString(message.packetId))
                            return "packetId: string expected";
                    if (message.intentType != null && Object.hasOwnProperty.call(message, "intentType"))
                        switch (message.intentType) {
                        default:
                            return "intentType: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                        case 8:
                        case 9:
                        case 10:
                        case 11:
                        case 12:
                        case 13:
                        case 14:
                        case 15:
                        case 16:
                        case 17:
                        case 18:
                        case 19:
                            break;
                        }
                    if (message.clientTimestampMs != null && Object.hasOwnProperty.call(message, "clientTimestampMs"))
                        if (!$util.isInteger(message.clientTimestampMs) && !(message.clientTimestampMs && $util.isInteger(message.clientTimestampMs.low) && $util.isInteger(message.clientTimestampMs.high)))
                            return "clientTimestampMs: integer|Long expected";
                    if (message.reqSitAtSeat != null && Object.hasOwnProperty.call(message, "reqSitAtSeat")) {
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqSitAtSeat.verify(message.reqSitAtSeat, long + 1);
                            if (error)
                                return "reqSitAtSeat." + error;
                        }
                    }
                    if (message.reqTableAction != null && Object.hasOwnProperty.call(message, "reqTableAction")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqTableAction.verify(message.reqTableAction, long + 1);
                            if (error)
                                return "reqTableAction." + error;
                        }
                    }
                    if (message.reqLeaveSeat != null && Object.hasOwnProperty.call(message, "reqLeaveSeat")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqLeaveSeat.verify(message.reqLeaveSeat, long + 1);
                            if (error)
                                return "reqLeaveSeat." + error;
                        }
                    }
                    if (message.reqSpectateTable != null && Object.hasOwnProperty.call(message, "reqSpectateTable")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqSpectateTable.verify(message.reqSpectateTable, long + 1);
                            if (error)
                                return "reqSpectateTable." + error;
                        }
                    }
                    if (message.reqSyncTable != null && Object.hasOwnProperty.call(message, "reqSyncTable")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqSyncTable.verify(message.reqSyncTable, long + 1);
                            if (error)
                                return "reqSyncTable." + error;
                        }
                    }
                    if (message.reqQueueTable != null && Object.hasOwnProperty.call(message, "reqQueueTable")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqQueueTable.verify(message.reqQueueTable, long + 1);
                            if (error)
                                return "reqQueueTable." + error;
                        }
                    }
                    if (message.reqLeaveQueue != null && Object.hasOwnProperty.call(message, "reqLeaveQueue")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqLeaveQueue.verify(message.reqLeaveQueue, long + 1);
                            if (error)
                                return "reqLeaveQueue." + error;
                        }
                    }
                    if (message.reqSyncFloor != null && Object.hasOwnProperty.call(message, "reqSyncFloor")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqSyncFloor.verify(message.reqSyncFloor, long + 1);
                            if (error)
                                return "reqSyncFloor." + error;
                        }
                    }
                    if (message.reqFloorEmote != null && Object.hasOwnProperty.call(message, "reqFloorEmote")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqFloorEmote.verify(message.reqFloorEmote, long + 1);
                            if (error)
                                return "reqFloorEmote." + error;
                        }
                    }
                    if (message.reqShardHop != null && Object.hasOwnProperty.call(message, "reqShardHop")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqShardHop.verify(message.reqShardHop, long + 1);
                            if (error)
                                return "reqShardHop." + error;
                        }
                    }
                    if (message.reqCreatePrivateLobby != null && Object.hasOwnProperty.call(message, "reqCreatePrivateLobby")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqCreatePrivateLobby.verify(message.reqCreatePrivateLobby, long + 1);
                            if (error)
                                return "reqCreatePrivateLobby." + error;
                        }
                    }
                    if (message.reqJoinPrivateLobby != null && Object.hasOwnProperty.call(message, "reqJoinPrivateLobby")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqJoinPrivateLobby.verify(message.reqJoinPrivateLobby, long + 1);
                            if (error)
                                return "reqJoinPrivateLobby." + error;
                        }
                    }
                    if (message.reqUpdateLobbyConfig != null && Object.hasOwnProperty.call(message, "reqUpdateLobbyConfig")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqUpdateLobbyConfig.verify(message.reqUpdateLobbyConfig, long + 1);
                            if (error)
                                return "reqUpdateLobbyConfig." + error;
                        }
                    }
                    if (message.reqSpectatorReaction != null && Object.hasOwnProperty.call(message, "reqSpectatorReaction")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqSpectatorReaction.verify(message.reqSpectatorReaction, long + 1);
                            if (error)
                                return "reqSpectatorReaction." + error;
                        }
                    }
                    if (message.reqEquipCosmetic != null && Object.hasOwnProperty.call(message, "reqEquipCosmetic")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqEquipCosmetic.verify(message.reqEquipCosmetic, long + 1);
                            if (error)
                                return "reqEquipCosmetic." + error;
                        }
                    }
                    if (message.reqClaimMission != null && Object.hasOwnProperty.call(message, "reqClaimMission")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqClaimMission.verify(message.reqClaimMission, long + 1);
                            if (error)
                                return "reqClaimMission." + error;
                        }
                    }
                    if (message.reqOrderTableService != null && Object.hasOwnProperty.call(message, "reqOrderTableService")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqOrderTableService.verify(message.reqOrderTableService, long + 1);
                            if (error)
                                return "reqOrderTableService." + error;
                        }
                    }
                    if (message.reqChangeFloor != null && Object.hasOwnProperty.call(message, "reqChangeFloor")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqChangeFloor.verify(message.reqChangeFloor, long + 1);
                            if (error)
                                return "reqChangeFloor." + error;
                        }
                    }
                    if (message.reqSlotSpin != null && Object.hasOwnProperty.call(message, "reqSlotSpin")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ReqSlotSpin.verify(message.reqSlotSpin, long + 1);
                            if (error)
                                return "reqSlotSpin." + error;
                        }
                    }
                    return null;
                };

                ClientPacket.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ClientPacket)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ClientPacket: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ClientPacket();
                    if (object.packetId != null)
                        message.packetId = String(object.packetId);
                    switch (object.intentType) {
                    default:
                        if (typeof object.intentType === "number") {
                            message.intentType = object.intentType;
                            break;
                        }
                        break;
                    case "CLIENT_INTENT_UNSPECIFIED":
                    case 0:
                        message.intentType = 0;
                        break;
                    case "REQ_SIT_AT_SEAT":
                    case 1:
                        message.intentType = 1;
                        break;
                    case "REQ_TABLE_ACTION":
                    case 2:
                        message.intentType = 2;
                        break;
                    case "REQ_LEAVE_SEAT":
                    case 3:
                        message.intentType = 3;
                        break;
                    case "REQ_SPECTATE_TABLE":
                    case 4:
                        message.intentType = 4;
                        break;
                    case "REQ_SYNC_TABLE":
                    case 5:
                        message.intentType = 5;
                        break;
                    case "REQ_QUEUE_TABLE":
                    case 6:
                        message.intentType = 6;
                        break;
                    case "REQ_LEAVE_QUEUE":
                    case 7:
                        message.intentType = 7;
                        break;
                    case "REQ_SYNC_FLOOR":
                    case 8:
                        message.intentType = 8;
                        break;
                    case "REQ_FLOOR_EMOTE":
                    case 9:
                        message.intentType = 9;
                        break;
                    case "REQ_SHARD_HOP":
                    case 10:
                        message.intentType = 10;
                        break;
                    case "REQ_CREATE_PRIVATE_LOBBY":
                    case 11:
                        message.intentType = 11;
                        break;
                    case "REQ_JOIN_PRIVATE_LOBBY":
                    case 12:
                        message.intentType = 12;
                        break;
                    case "REQ_UPDATE_LOBBY_CONFIG":
                    case 13:
                        message.intentType = 13;
                        break;
                    case "REQ_SPECTATOR_REACTION":
                    case 14:
                        message.intentType = 14;
                        break;
                    case "REQ_EQUIP_COSMETIC":
                    case 15:
                        message.intentType = 15;
                        break;
                    case "REQ_CLAIM_MISSION":
                    case 16:
                        message.intentType = 16;
                        break;
                    case "REQ_ORDER_TABLE_SERVICE":
                    case 17:
                        message.intentType = 17;
                        break;
                    case "REQ_CHANGE_FLOOR":
                    case 18:
                        message.intentType = 18;
                        break;
                    case "REQ_SLOT_SPIN":
                    case 19:
                        message.intentType = 19;
                        break;
                    }
                    if (object.clientTimestampMs != null)
                        if ($util.Long)
                            message.clientTimestampMs = $util.Long.fromValue(object.clientTimestampMs, false);
                        else if (typeof object.clientTimestampMs === "string")
                            message.clientTimestampMs = parseInt(object.clientTimestampMs, 10);
                        else if (typeof object.clientTimestampMs === "number")
                            message.clientTimestampMs = object.clientTimestampMs;
                        else if (typeof object.clientTimestampMs === "object")
                            message.clientTimestampMs = new $util.LongBits(object.clientTimestampMs.low >>> 0, object.clientTimestampMs.high >>> 0).toNumber();
                    if (object.reqSitAtSeat != null) {
                        if (!$util.isObject(object.reqSitAtSeat))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqSitAtSeat: object expected");
                        message.reqSitAtSeat = $root.velvet_noir.table.v1.ReqSitAtSeat.fromObject(object.reqSitAtSeat, long + 1);
                    }
                    if (object.reqTableAction != null) {
                        if (!$util.isObject(object.reqTableAction))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqTableAction: object expected");
                        message.reqTableAction = $root.velvet_noir.table.v1.ReqTableAction.fromObject(object.reqTableAction, long + 1);
                    }
                    if (object.reqLeaveSeat != null) {
                        if (!$util.isObject(object.reqLeaveSeat))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqLeaveSeat: object expected");
                        message.reqLeaveSeat = $root.velvet_noir.table.v1.ReqLeaveSeat.fromObject(object.reqLeaveSeat, long + 1);
                    }
                    if (object.reqSpectateTable != null) {
                        if (!$util.isObject(object.reqSpectateTable))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqSpectateTable: object expected");
                        message.reqSpectateTable = $root.velvet_noir.table.v1.ReqSpectateTable.fromObject(object.reqSpectateTable, long + 1);
                    }
                    if (object.reqSyncTable != null) {
                        if (!$util.isObject(object.reqSyncTable))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqSyncTable: object expected");
                        message.reqSyncTable = $root.velvet_noir.table.v1.ReqSyncTable.fromObject(object.reqSyncTable, long + 1);
                    }
                    if (object.reqQueueTable != null) {
                        if (!$util.isObject(object.reqQueueTable))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqQueueTable: object expected");
                        message.reqQueueTable = $root.velvet_noir.table.v1.ReqQueueTable.fromObject(object.reqQueueTable, long + 1);
                    }
                    if (object.reqLeaveQueue != null) {
                        if (!$util.isObject(object.reqLeaveQueue))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqLeaveQueue: object expected");
                        message.reqLeaveQueue = $root.velvet_noir.table.v1.ReqLeaveQueue.fromObject(object.reqLeaveQueue, long + 1);
                    }
                    if (object.reqSyncFloor != null) {
                        if (!$util.isObject(object.reqSyncFloor))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqSyncFloor: object expected");
                        message.reqSyncFloor = $root.velvet_noir.table.v1.ReqSyncFloor.fromObject(object.reqSyncFloor, long + 1);
                    }
                    if (object.reqFloorEmote != null) {
                        if (!$util.isObject(object.reqFloorEmote))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqFloorEmote: object expected");
                        message.reqFloorEmote = $root.velvet_noir.table.v1.ReqFloorEmote.fromObject(object.reqFloorEmote, long + 1);
                    }
                    if (object.reqShardHop != null) {
                        if (!$util.isObject(object.reqShardHop))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqShardHop: object expected");
                        message.reqShardHop = $root.velvet_noir.table.v1.ReqShardHop.fromObject(object.reqShardHop, long + 1);
                    }
                    if (object.reqCreatePrivateLobby != null) {
                        if (!$util.isObject(object.reqCreatePrivateLobby))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqCreatePrivateLobby: object expected");
                        message.reqCreatePrivateLobby = $root.velvet_noir.table.v1.ReqCreatePrivateLobby.fromObject(object.reqCreatePrivateLobby, long + 1);
                    }
                    if (object.reqJoinPrivateLobby != null) {
                        if (!$util.isObject(object.reqJoinPrivateLobby))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqJoinPrivateLobby: object expected");
                        message.reqJoinPrivateLobby = $root.velvet_noir.table.v1.ReqJoinPrivateLobby.fromObject(object.reqJoinPrivateLobby, long + 1);
                    }
                    if (object.reqUpdateLobbyConfig != null) {
                        if (!$util.isObject(object.reqUpdateLobbyConfig))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqUpdateLobbyConfig: object expected");
                        message.reqUpdateLobbyConfig = $root.velvet_noir.table.v1.ReqUpdateLobbyConfig.fromObject(object.reqUpdateLobbyConfig, long + 1);
                    }
                    if (object.reqSpectatorReaction != null) {
                        if (!$util.isObject(object.reqSpectatorReaction))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqSpectatorReaction: object expected");
                        message.reqSpectatorReaction = $root.velvet_noir.table.v1.ReqSpectatorReaction.fromObject(object.reqSpectatorReaction, long + 1);
                    }
                    if (object.reqEquipCosmetic != null) {
                        if (!$util.isObject(object.reqEquipCosmetic))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqEquipCosmetic: object expected");
                        message.reqEquipCosmetic = $root.velvet_noir.table.v1.ReqEquipCosmetic.fromObject(object.reqEquipCosmetic, long + 1);
                    }
                    if (object.reqClaimMission != null) {
                        if (!$util.isObject(object.reqClaimMission))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqClaimMission: object expected");
                        message.reqClaimMission = $root.velvet_noir.table.v1.ReqClaimMission.fromObject(object.reqClaimMission, long + 1);
                    }
                    if (object.reqOrderTableService != null) {
                        if (!$util.isObject(object.reqOrderTableService))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqOrderTableService: object expected");
                        message.reqOrderTableService = $root.velvet_noir.table.v1.ReqOrderTableService.fromObject(object.reqOrderTableService, long + 1);
                    }
                    if (object.reqChangeFloor != null) {
                        if (!$util.isObject(object.reqChangeFloor))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqChangeFloor: object expected");
                        message.reqChangeFloor = $root.velvet_noir.table.v1.ReqChangeFloor.fromObject(object.reqChangeFloor, long + 1);
                    }
                    if (object.reqSlotSpin != null) {
                        if (!$util.isObject(object.reqSlotSpin))
                            throw TypeError(".velvet_noir.table.v1.ClientPacket.reqSlotSpin: object expected");
                        message.reqSlotSpin = $root.velvet_noir.table.v1.ReqSlotSpin.fromObject(object.reqSlotSpin, long + 1);
                    }
                    return message;
                };

                ClientPacket.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.packetId = "";
                        object.intentType = options.enums === String ? "CLIENT_INTENT_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.clientTimestampMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.clientTimestampMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    }
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        object.packetId = message.packetId;
                    if (message.intentType != null && Object.hasOwnProperty.call(message, "intentType"))
                        object.intentType = options.enums === String ? $root.velvet_noir.table.v1.ClientIntentType[message.intentType] === undefined ? message.intentType : $root.velvet_noir.table.v1.ClientIntentType[message.intentType] : message.intentType;
                    if (message.clientTimestampMs != null && Object.hasOwnProperty.call(message, "clientTimestampMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.clientTimestampMs = typeof message.clientTimestampMs === "number" ? BigInt(message.clientTimestampMs) : $util.Long.fromBits(message.clientTimestampMs.low >>> 0, message.clientTimestampMs.high >>> 0, false).toBigInt();
                        else if (typeof message.clientTimestampMs === "number")
                            object.clientTimestampMs = options.longs === String ? String(message.clientTimestampMs) : message.clientTimestampMs;
                        else
                            object.clientTimestampMs = options.longs === String ? $util.Long.prototype.toString.call(message.clientTimestampMs) : options.longs === Number ? new $util.LongBits(message.clientTimestampMs.low >>> 0, message.clientTimestampMs.high >>> 0).toNumber() : message.clientTimestampMs;
                    if (message.reqSitAtSeat != null && Object.hasOwnProperty.call(message, "reqSitAtSeat")) {
                        object.reqSitAtSeat = $root.velvet_noir.table.v1.ReqSitAtSeat.toObject(message.reqSitAtSeat, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqSitAtSeat";
                    }
                    if (message.reqTableAction != null && Object.hasOwnProperty.call(message, "reqTableAction")) {
                        object.reqTableAction = $root.velvet_noir.table.v1.ReqTableAction.toObject(message.reqTableAction, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqTableAction";
                    }
                    if (message.reqLeaveSeat != null && Object.hasOwnProperty.call(message, "reqLeaveSeat")) {
                        object.reqLeaveSeat = $root.velvet_noir.table.v1.ReqLeaveSeat.toObject(message.reqLeaveSeat, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqLeaveSeat";
                    }
                    if (message.reqSpectateTable != null && Object.hasOwnProperty.call(message, "reqSpectateTable")) {
                        object.reqSpectateTable = $root.velvet_noir.table.v1.ReqSpectateTable.toObject(message.reqSpectateTable, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqSpectateTable";
                    }
                    if (message.reqSyncTable != null && Object.hasOwnProperty.call(message, "reqSyncTable")) {
                        object.reqSyncTable = $root.velvet_noir.table.v1.ReqSyncTable.toObject(message.reqSyncTable, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqSyncTable";
                    }
                    if (message.reqQueueTable != null && Object.hasOwnProperty.call(message, "reqQueueTable")) {
                        object.reqQueueTable = $root.velvet_noir.table.v1.ReqQueueTable.toObject(message.reqQueueTable, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqQueueTable";
                    }
                    if (message.reqLeaveQueue != null && Object.hasOwnProperty.call(message, "reqLeaveQueue")) {
                        object.reqLeaveQueue = $root.velvet_noir.table.v1.ReqLeaveQueue.toObject(message.reqLeaveQueue, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqLeaveQueue";
                    }
                    if (message.reqSyncFloor != null && Object.hasOwnProperty.call(message, "reqSyncFloor")) {
                        object.reqSyncFloor = $root.velvet_noir.table.v1.ReqSyncFloor.toObject(message.reqSyncFloor, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqSyncFloor";
                    }
                    if (message.reqFloorEmote != null && Object.hasOwnProperty.call(message, "reqFloorEmote")) {
                        object.reqFloorEmote = $root.velvet_noir.table.v1.ReqFloorEmote.toObject(message.reqFloorEmote, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqFloorEmote";
                    }
                    if (message.reqShardHop != null && Object.hasOwnProperty.call(message, "reqShardHop")) {
                        object.reqShardHop = $root.velvet_noir.table.v1.ReqShardHop.toObject(message.reqShardHop, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqShardHop";
                    }
                    if (message.reqCreatePrivateLobby != null && Object.hasOwnProperty.call(message, "reqCreatePrivateLobby")) {
                        object.reqCreatePrivateLobby = $root.velvet_noir.table.v1.ReqCreatePrivateLobby.toObject(message.reqCreatePrivateLobby, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqCreatePrivateLobby";
                    }
                    if (message.reqJoinPrivateLobby != null && Object.hasOwnProperty.call(message, "reqJoinPrivateLobby")) {
                        object.reqJoinPrivateLobby = $root.velvet_noir.table.v1.ReqJoinPrivateLobby.toObject(message.reqJoinPrivateLobby, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqJoinPrivateLobby";
                    }
                    if (message.reqUpdateLobbyConfig != null && Object.hasOwnProperty.call(message, "reqUpdateLobbyConfig")) {
                        object.reqUpdateLobbyConfig = $root.velvet_noir.table.v1.ReqUpdateLobbyConfig.toObject(message.reqUpdateLobbyConfig, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqUpdateLobbyConfig";
                    }
                    if (message.reqSpectatorReaction != null && Object.hasOwnProperty.call(message, "reqSpectatorReaction")) {
                        object.reqSpectatorReaction = $root.velvet_noir.table.v1.ReqSpectatorReaction.toObject(message.reqSpectatorReaction, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqSpectatorReaction";
                    }
                    if (message.reqEquipCosmetic != null && Object.hasOwnProperty.call(message, "reqEquipCosmetic")) {
                        object.reqEquipCosmetic = $root.velvet_noir.table.v1.ReqEquipCosmetic.toObject(message.reqEquipCosmetic, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqEquipCosmetic";
                    }
                    if (message.reqClaimMission != null && Object.hasOwnProperty.call(message, "reqClaimMission")) {
                        object.reqClaimMission = $root.velvet_noir.table.v1.ReqClaimMission.toObject(message.reqClaimMission, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqClaimMission";
                    }
                    if (message.reqOrderTableService != null && Object.hasOwnProperty.call(message, "reqOrderTableService")) {
                        object.reqOrderTableService = $root.velvet_noir.table.v1.ReqOrderTableService.toObject(message.reqOrderTableService, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqOrderTableService";
                    }
                    if (message.reqChangeFloor != null && Object.hasOwnProperty.call(message, "reqChangeFloor")) {
                        object.reqChangeFloor = $root.velvet_noir.table.v1.ReqChangeFloor.toObject(message.reqChangeFloor, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqChangeFloor";
                    }
                    if (message.reqSlotSpin != null && Object.hasOwnProperty.call(message, "reqSlotSpin")) {
                        object.reqSlotSpin = $root.velvet_noir.table.v1.ReqSlotSpin.toObject(message.reqSlotSpin, options, q + 1);
                        if (options.oneofs)
                            object.payload = "reqSlotSpin";
                    }
                    return object;
                };

                ClientPacket.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ClientPacket.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ClientPacket";
                };

                return ClientPacket;
            })();

            v1.Card = (function() {

                function Card(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                Card.prototype.rank = 0;
                Card.prototype.suit = 0;
                Card.prototype.faceUp = false;

                Card.create = function create(properties) {
                    return new Card(properties);
                };

                Card.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.rank != null && Object.hasOwnProperty.call(message, "rank"))
                        writer.uint32(8).int32(message.rank);
                    if (message.suit != null && Object.hasOwnProperty.call(message, "suit"))
                        writer.uint32(16).int32(message.suit);
                    if (message.faceUp != null && Object.hasOwnProperty.call(message, "faceUp"))
                        writer.uint32(24).bool(message.faceUp);
                    return writer;
                };

                Card.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.Card();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.rank = reader.int32();
                                break;
                            }
                        case 2: {
                                message.suit = reader.int32();
                                break;
                            }
                        case 3: {
                                message.faceUp = reader.bool();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                Card.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.rank != null && Object.hasOwnProperty.call(message, "rank"))
                        switch (message.rank) {
                        default:
                            return "rank: enum value expected";
                        case 0:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                        case 8:
                        case 9:
                        case 10:
                        case 11:
                        case 12:
                        case 13:
                        case 14:
                            break;
                        }
                    if (message.suit != null && Object.hasOwnProperty.call(message, "suit"))
                        switch (message.suit) {
                        default:
                            return "suit: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                            break;
                        }
                    if (message.faceUp != null && Object.hasOwnProperty.call(message, "faceUp"))
                        if (typeof message.faceUp !== "boolean")
                            return "faceUp: boolean expected";
                    return null;
                };

                Card.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.Card)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.Card: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.Card();
                    switch (object.rank) {
                    default:
                        if (typeof object.rank === "number") {
                            message.rank = object.rank;
                            break;
                        }
                        break;
                    case "RANK_UNSPECIFIED":
                    case 0:
                        message.rank = 0;
                        break;
                    case "RANK_2":
                    case 2:
                        message.rank = 2;
                        break;
                    case "RANK_3":
                    case 3:
                        message.rank = 3;
                        break;
                    case "RANK_4":
                    case 4:
                        message.rank = 4;
                        break;
                    case "RANK_5":
                    case 5:
                        message.rank = 5;
                        break;
                    case "RANK_6":
                    case 6:
                        message.rank = 6;
                        break;
                    case "RANK_7":
                    case 7:
                        message.rank = 7;
                        break;
                    case "RANK_8":
                    case 8:
                        message.rank = 8;
                        break;
                    case "RANK_9":
                    case 9:
                        message.rank = 9;
                        break;
                    case "RANK_10":
                    case 10:
                        message.rank = 10;
                        break;
                    case "RANK_J":
                    case 11:
                        message.rank = 11;
                        break;
                    case "RANK_Q":
                    case 12:
                        message.rank = 12;
                        break;
                    case "RANK_K":
                    case 13:
                        message.rank = 13;
                        break;
                    case "RANK_A":
                    case 14:
                        message.rank = 14;
                        break;
                    }
                    switch (object.suit) {
                    default:
                        if (typeof object.suit === "number") {
                            message.suit = object.suit;
                            break;
                        }
                        break;
                    case "SUIT_UNSPECIFIED":
                    case 0:
                        message.suit = 0;
                        break;
                    case "SPADES":
                    case 1:
                        message.suit = 1;
                        break;
                    case "HEARTS":
                    case 2:
                        message.suit = 2;
                        break;
                    case "DIAMONDS":
                    case 3:
                        message.suit = 3;
                        break;
                    case "CLUBS":
                    case 4:
                        message.suit = 4;
                        break;
                    }
                    if (object.faceUp != null)
                        message.faceUp = Boolean(object.faceUp);
                    return message;
                };

                Card.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.rank = options.enums === String ? "RANK_UNSPECIFIED" : 0;
                        object.suit = options.enums === String ? "SUIT_UNSPECIFIED" : 0;
                        object.faceUp = false;
                    }
                    if (message.rank != null && Object.hasOwnProperty.call(message, "rank"))
                        object.rank = options.enums === String ? $root.velvet_noir.table.v1.CardRank[message.rank] === undefined ? message.rank : $root.velvet_noir.table.v1.CardRank[message.rank] : message.rank;
                    if (message.suit != null && Object.hasOwnProperty.call(message, "suit"))
                        object.suit = options.enums === String ? $root.velvet_noir.table.v1.CardSuit[message.suit] === undefined ? message.suit : $root.velvet_noir.table.v1.CardSuit[message.suit] : message.suit;
                    if (message.faceUp != null && Object.hasOwnProperty.call(message, "faceUp"))
                        object.faceUp = message.faceUp;
                    return object;
                };

                Card.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                Card.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.Card";
                };

                return Card;
            })();

            v1.SeatSeed = (function() {

                function SeatSeed(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                SeatSeed.prototype.seatIndex = 0;
                SeatSeed.prototype.playerId = "";
                SeatSeed.prototype.clientSeed = "";

                SeatSeed.create = function create(properties) {
                    return new SeatSeed(properties);
                };

                SeatSeed.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        writer.uint32(8).uint32(message.seatIndex);
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(18).string(message.playerId);
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        writer.uint32(26).string(message.clientSeed);
                    return writer;
                };

                SeatSeed.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.SeatSeed();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.seatIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 3: {
                                message.clientSeed = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                SeatSeed.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        if (!$util.isInteger(message.seatIndex))
                            return "seatIndex: integer expected";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        if (!$util.isString(message.clientSeed))
                            return "clientSeed: string expected";
                    return null;
                };

                SeatSeed.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.SeatSeed)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.SeatSeed: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.SeatSeed();
                    if (object.seatIndex != null)
                        message.seatIndex = object.seatIndex >>> 0;
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.clientSeed != null)
                        message.clientSeed = String(object.clientSeed);
                    return message;
                };

                SeatSeed.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.seatIndex = 0;
                        object.playerId = "";
                        object.clientSeed = "";
                    }
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        object.seatIndex = message.seatIndex;
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        object.clientSeed = message.clientSeed;
                    return object;
                };

                SeatSeed.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                SeatSeed.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.SeatSeed";
                };

                return SeatSeed;
            })();

            v1.SeatSnapshot = (function() {

                function SeatSnapshot(properties) {
                    this.cards = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                SeatSnapshot.prototype.seatIndex = 0;
                SeatSnapshot.prototype.playerId = "";
                SeatSnapshot.prototype.displayName = "";
                SeatSnapshot.prototype.status = 0;
                SeatSnapshot.prototype.chips = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                SeatSnapshot.prototype.totalBet = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                SeatSnapshot.prototype.isSeen = false;
                SeatSnapshot.prototype.blindTurnsUsed = 0;
                SeatSnapshot.prototype.clientSeed = "";
                SeatSnapshot.prototype.cards = $util.emptyArray;
                SeatSnapshot.prototype.handCategory = "";
                SeatSnapshot.prototype.roundBet = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                SeatSnapshot.prototype.isBot = false;
                SeatSnapshot.prototype.avatarPreset = "";
                SeatSnapshot.prototype.lastAction = "";

                SeatSnapshot.create = function create(properties) {
                    return new SeatSnapshot(properties);
                };

                SeatSnapshot.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        writer.uint32(8).uint32(message.seatIndex);
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(18).string(message.playerId);
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        writer.uint32(26).string(message.displayName);
                    if (message.status != null && Object.hasOwnProperty.call(message, "status"))
                        writer.uint32(32).int32(message.status);
                    if (message.chips != null && Object.hasOwnProperty.call(message, "chips"))
                        writer.uint32(40).int64(message.chips);
                    if (message.totalBet != null && Object.hasOwnProperty.call(message, "totalBet"))
                        writer.uint32(48).int64(message.totalBet);
                    if (message.isSeen != null && Object.hasOwnProperty.call(message, "isSeen"))
                        writer.uint32(56).bool(message.isSeen);
                    if (message.blindTurnsUsed != null && Object.hasOwnProperty.call(message, "blindTurnsUsed"))
                        writer.uint32(64).uint32(message.blindTurnsUsed);
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        writer.uint32(74).string(message.clientSeed);
                    if (message.cards != null && message.cards.length)
                        for (let i = 0; i < message.cards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.cards[i], writer.uint32(82).fork(), q + 1).ldelim();
                    if (message.handCategory != null && Object.hasOwnProperty.call(message, "handCategory"))
                        writer.uint32(90).string(message.handCategory);
                    if (message.roundBet != null && Object.hasOwnProperty.call(message, "roundBet"))
                        writer.uint32(96).int64(message.roundBet);
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        writer.uint32(104).bool(message.isBot);
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        writer.uint32(114).string(message.avatarPreset);
                    if (message.lastAction != null && Object.hasOwnProperty.call(message, "lastAction"))
                        writer.uint32(122).string(message.lastAction);
                    return writer;
                };

                SeatSnapshot.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.SeatSnapshot();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.seatIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 3: {
                                message.displayName = reader.string();
                                break;
                            }
                        case 4: {
                                message.status = reader.int32();
                                break;
                            }
                        case 5: {
                                message.chips = reader.int64();
                                break;
                            }
                        case 6: {
                                message.totalBet = reader.int64();
                                break;
                            }
                        case 7: {
                                message.isSeen = reader.bool();
                                break;
                            }
                        case 8: {
                                message.blindTurnsUsed = reader.uint32();
                                break;
                            }
                        case 9: {
                                message.clientSeed = reader.string();
                                break;
                            }
                        case 10: {
                                if (!(message.cards && message.cards.length))
                                    message.cards = [];
                                message.cards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 11: {
                                message.handCategory = reader.string();
                                break;
                            }
                        case 12: {
                                message.roundBet = reader.int64();
                                break;
                            }
                        case 13: {
                                message.isBot = reader.bool();
                                break;
                            }
                        case 14: {
                                message.avatarPreset = reader.string();
                                break;
                            }
                        case 15: {
                                message.lastAction = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                SeatSnapshot.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        if (!$util.isInteger(message.seatIndex))
                            return "seatIndex: integer expected";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        if (!$util.isString(message.displayName))
                            return "displayName: string expected";
                    if (message.status != null && Object.hasOwnProperty.call(message, "status"))
                        switch (message.status) {
                        default:
                            return "status: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                            break;
                        }
                    if (message.chips != null && Object.hasOwnProperty.call(message, "chips"))
                        if (!$util.isInteger(message.chips) && !(message.chips && $util.isInteger(message.chips.low) && $util.isInteger(message.chips.high)))
                            return "chips: integer|Long expected";
                    if (message.totalBet != null && Object.hasOwnProperty.call(message, "totalBet"))
                        if (!$util.isInteger(message.totalBet) && !(message.totalBet && $util.isInteger(message.totalBet.low) && $util.isInteger(message.totalBet.high)))
                            return "totalBet: integer|Long expected";
                    if (message.isSeen != null && Object.hasOwnProperty.call(message, "isSeen"))
                        if (typeof message.isSeen !== "boolean")
                            return "isSeen: boolean expected";
                    if (message.blindTurnsUsed != null && Object.hasOwnProperty.call(message, "blindTurnsUsed"))
                        if (!$util.isInteger(message.blindTurnsUsed))
                            return "blindTurnsUsed: integer expected";
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        if (!$util.isString(message.clientSeed))
                            return "clientSeed: string expected";
                    if (message.cards != null && Object.hasOwnProperty.call(message, "cards")) {
                        if (!Array.isArray(message.cards))
                            return "cards: array expected";
                        for (let i = 0; i < message.cards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.cards[i], long + 1);
                            if (error)
                                return "cards." + error;
                        }
                    }
                    if (message.handCategory != null && Object.hasOwnProperty.call(message, "handCategory"))
                        if (!$util.isString(message.handCategory))
                            return "handCategory: string expected";
                    if (message.roundBet != null && Object.hasOwnProperty.call(message, "roundBet"))
                        if (!$util.isInteger(message.roundBet) && !(message.roundBet && $util.isInteger(message.roundBet.low) && $util.isInteger(message.roundBet.high)))
                            return "roundBet: integer|Long expected";
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        if (typeof message.isBot !== "boolean")
                            return "isBot: boolean expected";
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        if (!$util.isString(message.avatarPreset))
                            return "avatarPreset: string expected";
                    if (message.lastAction != null && Object.hasOwnProperty.call(message, "lastAction"))
                        if (!$util.isString(message.lastAction))
                            return "lastAction: string expected";
                    return null;
                };

                SeatSnapshot.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.SeatSnapshot)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.SeatSnapshot: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.SeatSnapshot();
                    if (object.seatIndex != null)
                        message.seatIndex = object.seatIndex >>> 0;
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.displayName != null)
                        message.displayName = String(object.displayName);
                    switch (object.status) {
                    default:
                        if (typeof object.status === "number") {
                            message.status = object.status;
                            break;
                        }
                        break;
                    case "SEAT_EMPTY":
                    case 0:
                        message.status = 0;
                        break;
                    case "SEAT_WAITING":
                    case 1:
                        message.status = 1;
                        break;
                    case "SEAT_ACTIVE":
                    case 2:
                        message.status = 2;
                        break;
                    case "SEAT_FOLDED":
                    case 3:
                        message.status = 3;
                        break;
                    case "SEAT_ALL_IN":
                    case 4:
                        message.status = 4;
                        break;
                    }
                    if (object.chips != null)
                        if ($util.Long)
                            message.chips = $util.Long.fromValue(object.chips, false);
                        else if (typeof object.chips === "string")
                            message.chips = parseInt(object.chips, 10);
                        else if (typeof object.chips === "number")
                            message.chips = object.chips;
                        else if (typeof object.chips === "object")
                            message.chips = new $util.LongBits(object.chips.low >>> 0, object.chips.high >>> 0).toNumber();
                    if (object.totalBet != null)
                        if ($util.Long)
                            message.totalBet = $util.Long.fromValue(object.totalBet, false);
                        else if (typeof object.totalBet === "string")
                            message.totalBet = parseInt(object.totalBet, 10);
                        else if (typeof object.totalBet === "number")
                            message.totalBet = object.totalBet;
                        else if (typeof object.totalBet === "object")
                            message.totalBet = new $util.LongBits(object.totalBet.low >>> 0, object.totalBet.high >>> 0).toNumber();
                    if (object.isSeen != null)
                        message.isSeen = Boolean(object.isSeen);
                    if (object.blindTurnsUsed != null)
                        message.blindTurnsUsed = object.blindTurnsUsed >>> 0;
                    if (object.clientSeed != null)
                        message.clientSeed = String(object.clientSeed);
                    if (object.cards) {
                        if (!Array.isArray(object.cards))
                            throw TypeError(".velvet_noir.table.v1.SeatSnapshot.cards: array expected");
                        message.cards = [];
                        for (let i = 0; i < object.cards.length; ++i) {
                            if (!$util.isObject(object.cards[i]))
                                throw TypeError(".velvet_noir.table.v1.SeatSnapshot.cards: object expected");
                            message.cards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.cards[i], long + 1);
                        }
                    }
                    if (object.handCategory != null)
                        message.handCategory = String(object.handCategory);
                    if (object.roundBet != null)
                        if ($util.Long)
                            message.roundBet = $util.Long.fromValue(object.roundBet, false);
                        else if (typeof object.roundBet === "string")
                            message.roundBet = parseInt(object.roundBet, 10);
                        else if (typeof object.roundBet === "number")
                            message.roundBet = object.roundBet;
                        else if (typeof object.roundBet === "object")
                            message.roundBet = new $util.LongBits(object.roundBet.low >>> 0, object.roundBet.high >>> 0).toNumber();
                    if (object.isBot != null)
                        message.isBot = Boolean(object.isBot);
                    if (object.avatarPreset != null)
                        message.avatarPreset = String(object.avatarPreset);
                    if (object.lastAction != null)
                        message.lastAction = String(object.lastAction);
                    return message;
                };

                SeatSnapshot.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.cards = [];
                    if (options.defaults) {
                        object.seatIndex = 0;
                        object.playerId = "";
                        object.displayName = "";
                        object.status = options.enums === String ? "SEAT_EMPTY" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.chips = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.chips = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.totalBet = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.totalBet = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.isSeen = false;
                        object.blindTurnsUsed = 0;
                        object.clientSeed = "";
                        object.handCategory = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.roundBet = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.roundBet = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.isBot = false;
                        object.avatarPreset = "";
                        object.lastAction = "";
                    }
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        object.seatIndex = message.seatIndex;
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        object.displayName = message.displayName;
                    if (message.status != null && Object.hasOwnProperty.call(message, "status"))
                        object.status = options.enums === String ? $root.velvet_noir.table.v1.SeatStatus[message.status] === undefined ? message.status : $root.velvet_noir.table.v1.SeatStatus[message.status] : message.status;
                    if (message.chips != null && Object.hasOwnProperty.call(message, "chips"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.chips = typeof message.chips === "number" ? BigInt(message.chips) : $util.Long.fromBits(message.chips.low >>> 0, message.chips.high >>> 0, false).toBigInt();
                        else if (typeof message.chips === "number")
                            object.chips = options.longs === String ? String(message.chips) : message.chips;
                        else
                            object.chips = options.longs === String ? $util.Long.prototype.toString.call(message.chips) : options.longs === Number ? new $util.LongBits(message.chips.low >>> 0, message.chips.high >>> 0).toNumber() : message.chips;
                    if (message.totalBet != null && Object.hasOwnProperty.call(message, "totalBet"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.totalBet = typeof message.totalBet === "number" ? BigInt(message.totalBet) : $util.Long.fromBits(message.totalBet.low >>> 0, message.totalBet.high >>> 0, false).toBigInt();
                        else if (typeof message.totalBet === "number")
                            object.totalBet = options.longs === String ? String(message.totalBet) : message.totalBet;
                        else
                            object.totalBet = options.longs === String ? $util.Long.prototype.toString.call(message.totalBet) : options.longs === Number ? new $util.LongBits(message.totalBet.low >>> 0, message.totalBet.high >>> 0).toNumber() : message.totalBet;
                    if (message.isSeen != null && Object.hasOwnProperty.call(message, "isSeen"))
                        object.isSeen = message.isSeen;
                    if (message.blindTurnsUsed != null && Object.hasOwnProperty.call(message, "blindTurnsUsed"))
                        object.blindTurnsUsed = message.blindTurnsUsed;
                    if (message.clientSeed != null && Object.hasOwnProperty.call(message, "clientSeed"))
                        object.clientSeed = message.clientSeed;
                    if (message.cards && message.cards.length) {
                        object.cards = [];
                        for (let j = 0; j < message.cards.length; ++j)
                            object.cards[j] = $root.velvet_noir.table.v1.Card.toObject(message.cards[j], options, q + 1);
                    }
                    if (message.handCategory != null && Object.hasOwnProperty.call(message, "handCategory"))
                        object.handCategory = message.handCategory;
                    if (message.roundBet != null && Object.hasOwnProperty.call(message, "roundBet"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.roundBet = typeof message.roundBet === "number" ? BigInt(message.roundBet) : $util.Long.fromBits(message.roundBet.low >>> 0, message.roundBet.high >>> 0, false).toBigInt();
                        else if (typeof message.roundBet === "number")
                            object.roundBet = options.longs === String ? String(message.roundBet) : message.roundBet;
                        else
                            object.roundBet = options.longs === String ? $util.Long.prototype.toString.call(message.roundBet) : options.longs === Number ? new $util.LongBits(message.roundBet.low >>> 0, message.roundBet.high >>> 0).toNumber() : message.roundBet;
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        object.isBot = message.isBot;
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        object.avatarPreset = message.avatarPreset;
                    if (message.lastAction != null && Object.hasOwnProperty.call(message, "lastAction"))
                        object.lastAction = message.lastAction;
                    return object;
                };

                SeatSnapshot.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                SeatSnapshot.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.SeatSnapshot";
                };

                return SeatSnapshot;
            })();

            v1.SideshowSnapshot = (function() {

                function SideshowSnapshot(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                SideshowSnapshot.prototype.requesterSeatIndex = 0;
                SideshowSnapshot.prototype.targetSeatIndex = 0;
                SideshowSnapshot.prototype.expiresAtMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                SideshowSnapshot.create = function create(properties) {
                    return new SideshowSnapshot(properties);
                };

                SideshowSnapshot.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        writer.uint32(8).uint32(message.requesterSeatIndex);
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        writer.uint32(16).uint32(message.targetSeatIndex);
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        writer.uint32(24).int64(message.expiresAtMs);
                    return writer;
                };

                SideshowSnapshot.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.SideshowSnapshot();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.requesterSeatIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                message.targetSeatIndex = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.expiresAtMs = reader.int64();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                SideshowSnapshot.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        if (!$util.isInteger(message.requesterSeatIndex))
                            return "requesterSeatIndex: integer expected";
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        if (!$util.isInteger(message.targetSeatIndex))
                            return "targetSeatIndex: integer expected";
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        if (!$util.isInteger(message.expiresAtMs) && !(message.expiresAtMs && $util.isInteger(message.expiresAtMs.low) && $util.isInteger(message.expiresAtMs.high)))
                            return "expiresAtMs: integer|Long expected";
                    return null;
                };

                SideshowSnapshot.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.SideshowSnapshot)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.SideshowSnapshot: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.SideshowSnapshot();
                    if (object.requesterSeatIndex != null)
                        message.requesterSeatIndex = object.requesterSeatIndex >>> 0;
                    if (object.targetSeatIndex != null)
                        message.targetSeatIndex = object.targetSeatIndex >>> 0;
                    if (object.expiresAtMs != null)
                        if ($util.Long)
                            message.expiresAtMs = $util.Long.fromValue(object.expiresAtMs, false);
                        else if (typeof object.expiresAtMs === "string")
                            message.expiresAtMs = parseInt(object.expiresAtMs, 10);
                        else if (typeof object.expiresAtMs === "number")
                            message.expiresAtMs = object.expiresAtMs;
                        else if (typeof object.expiresAtMs === "object")
                            message.expiresAtMs = new $util.LongBits(object.expiresAtMs.low >>> 0, object.expiresAtMs.high >>> 0).toNumber();
                    return message;
                };

                SideshowSnapshot.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.requesterSeatIndex = 0;
                        object.targetSeatIndex = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.expiresAtMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.expiresAtMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    }
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        object.requesterSeatIndex = message.requesterSeatIndex;
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        object.targetSeatIndex = message.targetSeatIndex;
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.expiresAtMs = typeof message.expiresAtMs === "number" ? BigInt(message.expiresAtMs) : $util.Long.fromBits(message.expiresAtMs.low >>> 0, message.expiresAtMs.high >>> 0, false).toBigInt();
                        else if (typeof message.expiresAtMs === "number")
                            object.expiresAtMs = options.longs === String ? String(message.expiresAtMs) : message.expiresAtMs;
                        else
                            object.expiresAtMs = options.longs === String ? $util.Long.prototype.toString.call(message.expiresAtMs) : options.longs === Number ? new $util.LongBits(message.expiresAtMs.low >>> 0, message.expiresAtMs.high >>> 0).toNumber() : message.expiresAtMs;
                    return object;
                };

                SideshowSnapshot.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                SideshowSnapshot.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.SideshowSnapshot";
                };

                return SideshowSnapshot;
            })();

            v1.ResActionAck = (function() {

                function ResActionAck(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ResActionAck.prototype.packetId = "";
                ResActionAck.prototype.handId = "";
                ResActionAck.prototype.state = 0;

                ResActionAck.create = function create(properties) {
                    return new ResActionAck(properties);
                };

                ResActionAck.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        writer.uint32(10).string(message.packetId);
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(18).string(message.handId);
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        writer.uint32(24).int32(message.state);
                    return writer;
                };

                ResActionAck.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ResActionAck();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.packetId = reader.string();
                                break;
                            }
                        case 2: {
                                message.handId = reader.string();
                                break;
                            }
                        case 3: {
                                message.state = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ResActionAck.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        if (!$util.isString(message.packetId))
                            return "packetId: string expected";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        switch (message.state) {
                        default:
                            return "state: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                            break;
                        }
                    return null;
                };

                ResActionAck.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ResActionAck)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ResActionAck: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ResActionAck();
                    if (object.packetId != null)
                        message.packetId = String(object.packetId);
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    switch (object.state) {
                    default:
                        if (typeof object.state === "number") {
                            message.state = object.state;
                            break;
                        }
                        break;
                    case "STATE_UNSPECIFIED":
                    case 0:
                        message.state = 0;
                        break;
                    case "IDLE":
                    case 1:
                        message.state = 1;
                        break;
                    case "BOOT_COLLECTION":
                    case 2:
                        message.state = 2;
                        break;
                    case "DEAL_3_CARDS":
                    case 3:
                        message.state = 3;
                        break;
                    case "BETTING_LOOP":
                    case 4:
                        message.state = 4;
                        break;
                    case "SIDESHOW_PENDING":
                    case 5:
                        message.state = 5;
                        break;
                    case "SHOWDOWN":
                    case 6:
                        message.state = 6;
                        break;
                    case "POT_SETTLEMENT":
                    case 7:
                        message.state = 7;
                        break;
                    }
                    return message;
                };

                ResActionAck.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.packetId = "";
                        object.handId = "";
                        object.state = options.enums === String ? "STATE_UNSPECIFIED" : 0;
                    }
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        object.packetId = message.packetId;
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        object.state = options.enums === String ? $root.velvet_noir.table.v1.TeenPattiState[message.state] === undefined ? message.state : $root.velvet_noir.table.v1.TeenPattiState[message.state] : message.state;
                    return object;
                };

                ResActionAck.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ResActionAck.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ResActionAck";
                };

                return ResActionAck;
            })();

            v1.ErrActionRejected = (function() {

                function ErrActionRejected(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ErrActionRejected.prototype.packetId = "";
                ErrActionRejected.prototype.code = 0;
                ErrActionRejected.prototype.message = "";

                ErrActionRejected.create = function create(properties) {
                    return new ErrActionRejected(properties);
                };

                ErrActionRejected.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        writer.uint32(10).string(message.packetId);
                    if (message.code != null && Object.hasOwnProperty.call(message, "code"))
                        writer.uint32(16).int32(message.code);
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        writer.uint32(26).string(message.message);
                    return writer;
                };

                ErrActionRejected.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ErrActionRejected();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.packetId = reader.string();
                                break;
                            }
                        case 2: {
                                message.code = reader.int32();
                                break;
                            }
                        case 3: {
                                message.message = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ErrActionRejected.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        if (!$util.isString(message.packetId))
                            return "packetId: string expected";
                    if (message.code != null && Object.hasOwnProperty.call(message, "code"))
                        switch (message.code) {
                        default:
                            return "code: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                        case 8:
                        case 9:
                        case 10:
                        case 11:
                        case 12:
                        case 13:
                        case 14:
                        case 15:
                        case 16:
                        case 17:
                        case 18:
                        case 19:
                        case 20:
                        case 21:
                        case 22:
                        case 23:
                        case 24:
                        case 25:
                        case 26:
                            break;
                        }
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        if (!$util.isString(message.message))
                            return "message: string expected";
                    return null;
                };

                ErrActionRejected.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ErrActionRejected)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ErrActionRejected: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ErrActionRejected();
                    if (object.packetId != null)
                        message.packetId = String(object.packetId);
                    switch (object.code) {
                    default:
                        if (typeof object.code === "number") {
                            message.code = object.code;
                            break;
                        }
                        break;
                    case "REJECTION_UNSPECIFIED":
                    case 0:
                        message.code = 0;
                        break;
                    case "MALFORMED_PACKET":
                    case 1:
                        message.code = 1;
                        break;
                    case "UNAUTHENTICATED":
                    case 2:
                        message.code = 2;
                        break;
                    case "TABLE_NOT_FOUND":
                    case 3:
                        message.code = 3;
                        break;
                    case "SEAT_OCCUPIED":
                    case 4:
                        message.code = 4;
                        break;
                    case "SEAT_OUT_OF_RANGE":
                    case 5:
                        message.code = 5;
                        break;
                    case "ALREADY_SEATED":
                    case 6:
                        message.code = 6;
                        break;
                    case "NOT_SEATED":
                    case 7:
                        message.code = 7;
                        break;
                    case "NOT_YOUR_TURN":
                    case 8:
                        message.code = 8;
                        break;
                    case "INVALID_STATE":
                    case 9:
                        message.code = 9;
                        break;
                    case "INVALID_ACTION":
                    case 10:
                        message.code = 10;
                        break;
                    case "INSUFFICIENT_CHIPS":
                    case 11:
                        message.code = 11;
                        break;
                    case "BLIND_LIMIT_REACHED":
                    case 12:
                        message.code = 12;
                        break;
                    case "SIDESHOW_NOT_ALLOWED":
                    case 13:
                        message.code = 13;
                        break;
                    case "SHOW_NOT_ALLOWED":
                    case 14:
                        message.code = 14;
                        break;
                    case "RATE_LIMITED":
                    case 15:
                        message.code = 15;
                        break;
                    case "STALE_HAND":
                    case 16:
                        message.code = 16;
                        break;
                    case "INVALID_INPUT":
                    case 17:
                        message.code = 17;
                        break;
                    case "ALREADY_QUEUED":
                    case 18:
                        message.code = 18;
                        break;
                    case "NOT_QUEUED":
                    case 19:
                        message.code = 19;
                        break;
                    case "INSUFFICIENT_REPUTATION":
                    case 20:
                        message.code = 20;
                        break;
                    case "LOBBY_PASS_EXHAUSTED":
                    case 21:
                        message.code = 21;
                        break;
                    case "ROOM_NOT_FOUND":
                    case 22:
                        message.code = 22;
                        break;
                    case "NOT_LOBBY_HOST":
                    case 23:
                        message.code = 23;
                        break;
                    case "SPLIT_LIMIT_REACHED":
                    case 24:
                        message.code = 24;
                        break;
                    case "INSURANCE_NOT_AVAILABLE":
                    case 25:
                        message.code = 25;
                        break;
                    case "NO_SHARD_AVAILABLE":
                    case 26:
                        message.code = 26;
                        break;
                    }
                    if (object.message != null)
                        message.message = String(object.message);
                    return message;
                };

                ErrActionRejected.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.packetId = "";
                        object.code = options.enums === String ? "REJECTION_UNSPECIFIED" : 0;
                        object.message = "";
                    }
                    if (message.packetId != null && Object.hasOwnProperty.call(message, "packetId"))
                        object.packetId = message.packetId;
                    if (message.code != null && Object.hasOwnProperty.call(message, "code"))
                        object.code = options.enums === String ? $root.velvet_noir.table.v1.RejectionCode[message.code] === undefined ? message.code : $root.velvet_noir.table.v1.RejectionCode[message.code] : message.code;
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        object.message = message.message;
                    return object;
                };

                ErrActionRejected.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ErrActionRejected.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ErrActionRejected";
                };

                return ErrActionRejected;
            })();

            v1.EvtSeedCommitment = (function() {

                function EvtSeedCommitment(properties) {
                    this.seatedClientSeeds = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtSeedCommitment.prototype.handId = "";
                EvtSeedCommitment.prototype.nonce = $util.Long ? $util.Long.fromBits(0,0,true) : 0;
                EvtSeedCommitment.prototype.serverSeedHash = "";
                EvtSeedCommitment.prototype.seatedClientSeeds = $util.emptyArray;

                EvtSeedCommitment.create = function create(properties) {
                    return new EvtSeedCommitment(properties);
                };

                EvtSeedCommitment.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(10).string(message.handId);
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        writer.uint32(16).uint64(message.nonce);
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        writer.uint32(26).string(message.serverSeedHash);
                    if (message.seatedClientSeeds != null && message.seatedClientSeeds.length)
                        for (let i = 0; i < message.seatedClientSeeds.length; ++i)
                            $root.velvet_noir.table.v1.SeatSeed.encode(message.seatedClientSeeds[i], writer.uint32(34).fork(), q + 1).ldelim();
                    return writer;
                };

                EvtSeedCommitment.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtSeedCommitment();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handId = reader.string();
                                break;
                            }
                        case 2: {
                                message.nonce = reader.uint64();
                                break;
                            }
                        case 3: {
                                message.serverSeedHash = reader.string();
                                break;
                            }
                        case 4: {
                                if (!(message.seatedClientSeeds && message.seatedClientSeeds.length))
                                    message.seatedClientSeeds = [];
                                message.seatedClientSeeds.push($root.velvet_noir.table.v1.SeatSeed.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtSeedCommitment.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        if (!$util.isInteger(message.nonce) && !(message.nonce && $util.isInteger(message.nonce.low) && $util.isInteger(message.nonce.high)))
                            return "nonce: integer|Long expected";
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        if (!$util.isString(message.serverSeedHash))
                            return "serverSeedHash: string expected";
                    if (message.seatedClientSeeds != null && Object.hasOwnProperty.call(message, "seatedClientSeeds")) {
                        if (!Array.isArray(message.seatedClientSeeds))
                            return "seatedClientSeeds: array expected";
                        for (let i = 0; i < message.seatedClientSeeds.length; ++i) {
                            let error = $root.velvet_noir.table.v1.SeatSeed.verify(message.seatedClientSeeds[i], long + 1);
                            if (error)
                                return "seatedClientSeeds." + error;
                        }
                    }
                    return null;
                };

                EvtSeedCommitment.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtSeedCommitment)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtSeedCommitment: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtSeedCommitment();
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.nonce != null)
                        if ($util.Long)
                            message.nonce = $util.Long.fromValue(object.nonce, true);
                        else if (typeof object.nonce === "string")
                            message.nonce = parseInt(object.nonce, 10);
                        else if (typeof object.nonce === "number")
                            message.nonce = object.nonce;
                        else if (typeof object.nonce === "object")
                            message.nonce = new $util.LongBits(object.nonce.low >>> 0, object.nonce.high >>> 0).toNumber(true);
                    if (object.serverSeedHash != null)
                        message.serverSeedHash = String(object.serverSeedHash);
                    if (object.seatedClientSeeds) {
                        if (!Array.isArray(object.seatedClientSeeds))
                            throw TypeError(".velvet_noir.table.v1.EvtSeedCommitment.seatedClientSeeds: array expected");
                        message.seatedClientSeeds = [];
                        for (let i = 0; i < object.seatedClientSeeds.length; ++i) {
                            if (!$util.isObject(object.seatedClientSeeds[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtSeedCommitment.seatedClientSeeds: object expected");
                            message.seatedClientSeeds[i] = $root.velvet_noir.table.v1.SeatSeed.fromObject(object.seatedClientSeeds[i], long + 1);
                        }
                    }
                    return message;
                };

                EvtSeedCommitment.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.seatedClientSeeds = [];
                    if (options.defaults) {
                        object.handId = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, true);
                            object.nonce = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.nonce = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.serverSeedHash = "";
                    }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.nonce = typeof message.nonce === "number" ? BigInt(message.nonce) : $util.Long.fromBits(message.nonce.low >>> 0, message.nonce.high >>> 0, true).toBigInt();
                        else if (typeof message.nonce === "number")
                            object.nonce = options.longs === String ? String(message.nonce) : message.nonce;
                        else
                            object.nonce = options.longs === String ? $util.Long.prototype.toString.call(message.nonce) : options.longs === Number ? new $util.LongBits(message.nonce.low >>> 0, message.nonce.high >>> 0).toNumber(true) : message.nonce;
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        object.serverSeedHash = message.serverSeedHash;
                    if (message.seatedClientSeeds && message.seatedClientSeeds.length) {
                        object.seatedClientSeeds = [];
                        for (let j = 0; j < message.seatedClientSeeds.length; ++j)
                            object.seatedClientSeeds[j] = $root.velvet_noir.table.v1.SeatSeed.toObject(message.seatedClientSeeds[j], options, q + 1);
                    }
                    return object;
                };

                EvtSeedCommitment.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtSeedCommitment.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtSeedCommitment";
                };

                return EvtSeedCommitment;
            })();

            v1.EvtSeedReveal = (function() {

                function EvtSeedReveal(properties) {
                    this.deckOrder = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtSeedReveal.prototype.handId = "";
                EvtSeedReveal.prototype.nonce = $util.Long ? $util.Long.fromBits(0,0,true) : 0;
                EvtSeedReveal.prototype.serverSeed = "";
                EvtSeedReveal.prototype.serverSeedHash = "";
                EvtSeedReveal.prototype.concatenatedClientSeeds = "";
                EvtSeedReveal.prototype.deckOrder = $util.emptyArray;

                EvtSeedReveal.create = function create(properties) {
                    return new EvtSeedReveal(properties);
                };

                EvtSeedReveal.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(10).string(message.handId);
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        writer.uint32(16).uint64(message.nonce);
                    if (message.serverSeed != null && Object.hasOwnProperty.call(message, "serverSeed"))
                        writer.uint32(26).string(message.serverSeed);
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        writer.uint32(34).string(message.serverSeedHash);
                    if (message.concatenatedClientSeeds != null && Object.hasOwnProperty.call(message, "concatenatedClientSeeds"))
                        writer.uint32(42).string(message.concatenatedClientSeeds);
                    if (message.deckOrder != null && message.deckOrder.length)
                        for (let i = 0; i < message.deckOrder.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.deckOrder[i], writer.uint32(50).fork(), q + 1).ldelim();
                    return writer;
                };

                EvtSeedReveal.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtSeedReveal();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handId = reader.string();
                                break;
                            }
                        case 2: {
                                message.nonce = reader.uint64();
                                break;
                            }
                        case 3: {
                                message.serverSeed = reader.string();
                                break;
                            }
                        case 4: {
                                message.serverSeedHash = reader.string();
                                break;
                            }
                        case 5: {
                                message.concatenatedClientSeeds = reader.string();
                                break;
                            }
                        case 6: {
                                if (!(message.deckOrder && message.deckOrder.length))
                                    message.deckOrder = [];
                                message.deckOrder.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtSeedReveal.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        if (!$util.isInteger(message.nonce) && !(message.nonce && $util.isInteger(message.nonce.low) && $util.isInteger(message.nonce.high)))
                            return "nonce: integer|Long expected";
                    if (message.serverSeed != null && Object.hasOwnProperty.call(message, "serverSeed"))
                        if (!$util.isString(message.serverSeed))
                            return "serverSeed: string expected";
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        if (!$util.isString(message.serverSeedHash))
                            return "serverSeedHash: string expected";
                    if (message.concatenatedClientSeeds != null && Object.hasOwnProperty.call(message, "concatenatedClientSeeds"))
                        if (!$util.isString(message.concatenatedClientSeeds))
                            return "concatenatedClientSeeds: string expected";
                    if (message.deckOrder != null && Object.hasOwnProperty.call(message, "deckOrder")) {
                        if (!Array.isArray(message.deckOrder))
                            return "deckOrder: array expected";
                        for (let i = 0; i < message.deckOrder.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.deckOrder[i], long + 1);
                            if (error)
                                return "deckOrder." + error;
                        }
                    }
                    return null;
                };

                EvtSeedReveal.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtSeedReveal)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtSeedReveal: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtSeedReveal();
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.nonce != null)
                        if ($util.Long)
                            message.nonce = $util.Long.fromValue(object.nonce, true);
                        else if (typeof object.nonce === "string")
                            message.nonce = parseInt(object.nonce, 10);
                        else if (typeof object.nonce === "number")
                            message.nonce = object.nonce;
                        else if (typeof object.nonce === "object")
                            message.nonce = new $util.LongBits(object.nonce.low >>> 0, object.nonce.high >>> 0).toNumber(true);
                    if (object.serverSeed != null)
                        message.serverSeed = String(object.serverSeed);
                    if (object.serverSeedHash != null)
                        message.serverSeedHash = String(object.serverSeedHash);
                    if (object.concatenatedClientSeeds != null)
                        message.concatenatedClientSeeds = String(object.concatenatedClientSeeds);
                    if (object.deckOrder) {
                        if (!Array.isArray(object.deckOrder))
                            throw TypeError(".velvet_noir.table.v1.EvtSeedReveal.deckOrder: array expected");
                        message.deckOrder = [];
                        for (let i = 0; i < object.deckOrder.length; ++i) {
                            if (!$util.isObject(object.deckOrder[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtSeedReveal.deckOrder: object expected");
                            message.deckOrder[i] = $root.velvet_noir.table.v1.Card.fromObject(object.deckOrder[i], long + 1);
                        }
                    }
                    return message;
                };

                EvtSeedReveal.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.deckOrder = [];
                    if (options.defaults) {
                        object.handId = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, true);
                            object.nonce = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.nonce = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.serverSeed = "";
                        object.serverSeedHash = "";
                        object.concatenatedClientSeeds = "";
                    }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.nonce = typeof message.nonce === "number" ? BigInt(message.nonce) : $util.Long.fromBits(message.nonce.low >>> 0, message.nonce.high >>> 0, true).toBigInt();
                        else if (typeof message.nonce === "number")
                            object.nonce = options.longs === String ? String(message.nonce) : message.nonce;
                        else
                            object.nonce = options.longs === String ? $util.Long.prototype.toString.call(message.nonce) : options.longs === Number ? new $util.LongBits(message.nonce.low >>> 0, message.nonce.high >>> 0).toNumber(true) : message.nonce;
                    if (message.serverSeed != null && Object.hasOwnProperty.call(message, "serverSeed"))
                        object.serverSeed = message.serverSeed;
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        object.serverSeedHash = message.serverSeedHash;
                    if (message.concatenatedClientSeeds != null && Object.hasOwnProperty.call(message, "concatenatedClientSeeds"))
                        object.concatenatedClientSeeds = message.concatenatedClientSeeds;
                    if (message.deckOrder && message.deckOrder.length) {
                        object.deckOrder = [];
                        for (let j = 0; j < message.deckOrder.length; ++j)
                            object.deckOrder[j] = $root.velvet_noir.table.v1.Card.toObject(message.deckOrder[j], options, q + 1);
                    }
                    return object;
                };

                EvtSeedReveal.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtSeedReveal.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtSeedReveal";
                };

                return EvtSeedReveal;
            })();

            v1.EvtTableSnapshot = (function() {

                function EvtTableSnapshot(properties) {
                    this.seats = [];
                    this.communityCards = [];
                    this.dealerCards = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtTableSnapshot.prototype.state = 0;
                EvtTableSnapshot.prototype.handId = "";
                EvtTableSnapshot.prototype.nonce = $util.Long ? $util.Long.fromBits(0,0,true) : 0;
                EvtTableSnapshot.prototype.bootAmount = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.pot = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.currentBlindStake = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.dealerSeatIndex = 0;
                EvtTableSnapshot.prototype.activeSeatIndex = 0;
                EvtTableSnapshot.prototype.turnExpiresAtMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.turnRemainingMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.serverSeedHash = "";
                EvtTableSnapshot.prototype.seats = $util.emptyArray;
                EvtTableSnapshot.prototype.sideshow = null;
                EvtTableSnapshot.prototype.spectatorCount = 0;
                EvtTableSnapshot.prototype.maxSeats = 0;
                EvtTableSnapshot.prototype.maxBlindTurns = 0;
                EvtTableSnapshot.prototype.maxBlindStake = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.gameType = 0;
                EvtTableSnapshot.prototype.street = 0;
                EvtTableSnapshot.prototype.communityCards = $util.emptyArray;
                EvtTableSnapshot.prototype.smallBlind = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.bigBlind = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.currentStreetBet = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.minRaise = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableSnapshot.prototype.smallBlindSeatIndex = 0;
                EvtTableSnapshot.prototype.bigBlindSeatIndex = 0;
                EvtTableSnapshot.prototype.roomCode = "";
                EvtTableSnapshot.prototype.dealerStatus = "";
                EvtTableSnapshot.prototype.teenPattiVariant = 0;
                EvtTableSnapshot.prototype.hukamWildCard = null;
                EvtTableSnapshot.prototype.floor = 0;
                EvtTableSnapshot.prototype.isSpectatorFogOfWar = false;
                EvtTableSnapshot.prototype.dealerCards = $util.emptyArray;
                EvtTableSnapshot.prototype.winningRouletteNumber = 0;

                EvtTableSnapshot.create = function create(properties) {
                    return new EvtTableSnapshot(properties);
                };

                EvtTableSnapshot.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        writer.uint32(8).int32(message.state);
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(18).string(message.handId);
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        writer.uint32(24).uint64(message.nonce);
                    if (message.bootAmount != null && Object.hasOwnProperty.call(message, "bootAmount"))
                        writer.uint32(32).int64(message.bootAmount);
                    if (message.pot != null && Object.hasOwnProperty.call(message, "pot"))
                        writer.uint32(40).int64(message.pot);
                    if (message.currentBlindStake != null && Object.hasOwnProperty.call(message, "currentBlindStake"))
                        writer.uint32(48).int64(message.currentBlindStake);
                    if (message.dealerSeatIndex != null && Object.hasOwnProperty.call(message, "dealerSeatIndex"))
                        writer.uint32(56).int32(message.dealerSeatIndex);
                    if (message.activeSeatIndex != null && Object.hasOwnProperty.call(message, "activeSeatIndex"))
                        writer.uint32(64).int32(message.activeSeatIndex);
                    if (message.turnExpiresAtMs != null && Object.hasOwnProperty.call(message, "turnExpiresAtMs"))
                        writer.uint32(72).int64(message.turnExpiresAtMs);
                    if (message.turnRemainingMs != null && Object.hasOwnProperty.call(message, "turnRemainingMs"))
                        writer.uint32(80).int64(message.turnRemainingMs);
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        writer.uint32(90).string(message.serverSeedHash);
                    if (message.seats != null && message.seats.length)
                        for (let i = 0; i < message.seats.length; ++i)
                            $root.velvet_noir.table.v1.SeatSnapshot.encode(message.seats[i], writer.uint32(98).fork(), q + 1).ldelim();
                    if (message.sideshow != null && Object.hasOwnProperty.call(message, "sideshow"))
                        $root.velvet_noir.table.v1.SideshowSnapshot.encode(message.sideshow, writer.uint32(106).fork(), q + 1).ldelim();
                    if (message.spectatorCount != null && Object.hasOwnProperty.call(message, "spectatorCount"))
                        writer.uint32(112).uint32(message.spectatorCount);
                    if (message.maxSeats != null && Object.hasOwnProperty.call(message, "maxSeats"))
                        writer.uint32(120).uint32(message.maxSeats);
                    if (message.maxBlindTurns != null && Object.hasOwnProperty.call(message, "maxBlindTurns"))
                        writer.uint32(128).uint32(message.maxBlindTurns);
                    if (message.maxBlindStake != null && Object.hasOwnProperty.call(message, "maxBlindStake"))
                        writer.uint32(136).int64(message.maxBlindStake);
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        writer.uint32(144).int32(message.gameType);
                    if (message.street != null && Object.hasOwnProperty.call(message, "street"))
                        writer.uint32(152).int32(message.street);
                    if (message.communityCards != null && message.communityCards.length)
                        for (let i = 0; i < message.communityCards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.communityCards[i], writer.uint32(162).fork(), q + 1).ldelim();
                    if (message.smallBlind != null && Object.hasOwnProperty.call(message, "smallBlind"))
                        writer.uint32(168).int64(message.smallBlind);
                    if (message.bigBlind != null && Object.hasOwnProperty.call(message, "bigBlind"))
                        writer.uint32(176).int64(message.bigBlind);
                    if (message.currentStreetBet != null && Object.hasOwnProperty.call(message, "currentStreetBet"))
                        writer.uint32(184).int64(message.currentStreetBet);
                    if (message.minRaise != null && Object.hasOwnProperty.call(message, "minRaise"))
                        writer.uint32(192).int64(message.minRaise);
                    if (message.smallBlindSeatIndex != null && Object.hasOwnProperty.call(message, "smallBlindSeatIndex"))
                        writer.uint32(200).int32(message.smallBlindSeatIndex);
                    if (message.bigBlindSeatIndex != null && Object.hasOwnProperty.call(message, "bigBlindSeatIndex"))
                        writer.uint32(208).int32(message.bigBlindSeatIndex);
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        writer.uint32(218).string(message.roomCode);
                    if (message.dealerStatus != null && Object.hasOwnProperty.call(message, "dealerStatus"))
                        writer.uint32(226).string(message.dealerStatus);
                    if (message.teenPattiVariant != null && Object.hasOwnProperty.call(message, "teenPattiVariant"))
                        writer.uint32(232).int32(message.teenPattiVariant);
                    if (message.hukamWildCard != null && Object.hasOwnProperty.call(message, "hukamWildCard"))
                        $root.velvet_noir.table.v1.Card.encode(message.hukamWildCard, writer.uint32(242).fork(), q + 1).ldelim();
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        writer.uint32(248).int32(message.floor);
                    if (message.isSpectatorFogOfWar != null && Object.hasOwnProperty.call(message, "isSpectatorFogOfWar"))
                        writer.uint32(256).bool(message.isSpectatorFogOfWar);
                    if (message.dealerCards != null && message.dealerCards.length)
                        for (let i = 0; i < message.dealerCards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.dealerCards[i], writer.uint32(266).fork(), q + 1).ldelim();
                    if (message.winningRouletteNumber != null && Object.hasOwnProperty.call(message, "winningRouletteNumber"))
                        writer.uint32(272).uint32(message.winningRouletteNumber);
                    return writer;
                };

                EvtTableSnapshot.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtTableSnapshot();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.state = reader.int32();
                                break;
                            }
                        case 2: {
                                message.handId = reader.string();
                                break;
                            }
                        case 3: {
                                message.nonce = reader.uint64();
                                break;
                            }
                        case 4: {
                                message.bootAmount = reader.int64();
                                break;
                            }
                        case 5: {
                                message.pot = reader.int64();
                                break;
                            }
                        case 6: {
                                message.currentBlindStake = reader.int64();
                                break;
                            }
                        case 7: {
                                message.dealerSeatIndex = reader.int32();
                                break;
                            }
                        case 8: {
                                message.activeSeatIndex = reader.int32();
                                break;
                            }
                        case 9: {
                                message.turnExpiresAtMs = reader.int64();
                                break;
                            }
                        case 10: {
                                message.turnRemainingMs = reader.int64();
                                break;
                            }
                        case 11: {
                                message.serverSeedHash = reader.string();
                                break;
                            }
                        case 12: {
                                if (!(message.seats && message.seats.length))
                                    message.seats = [];
                                message.seats.push($root.velvet_noir.table.v1.SeatSnapshot.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 13: {
                                message.sideshow = $root.velvet_noir.table.v1.SideshowSnapshot.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 14: {
                                message.spectatorCount = reader.uint32();
                                break;
                            }
                        case 15: {
                                message.maxSeats = reader.uint32();
                                break;
                            }
                        case 16: {
                                message.maxBlindTurns = reader.uint32();
                                break;
                            }
                        case 17: {
                                message.maxBlindStake = reader.int64();
                                break;
                            }
                        case 18: {
                                message.gameType = reader.int32();
                                break;
                            }
                        case 19: {
                                message.street = reader.int32();
                                break;
                            }
                        case 20: {
                                if (!(message.communityCards && message.communityCards.length))
                                    message.communityCards = [];
                                message.communityCards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 21: {
                                message.smallBlind = reader.int64();
                                break;
                            }
                        case 22: {
                                message.bigBlind = reader.int64();
                                break;
                            }
                        case 23: {
                                message.currentStreetBet = reader.int64();
                                break;
                            }
                        case 24: {
                                message.minRaise = reader.int64();
                                break;
                            }
                        case 25: {
                                message.smallBlindSeatIndex = reader.int32();
                                break;
                            }
                        case 26: {
                                message.bigBlindSeatIndex = reader.int32();
                                break;
                            }
                        case 27: {
                                message.roomCode = reader.string();
                                break;
                            }
                        case 28: {
                                message.dealerStatus = reader.string();
                                break;
                            }
                        case 29: {
                                message.teenPattiVariant = reader.int32();
                                break;
                            }
                        case 30: {
                                message.hukamWildCard = $root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 31: {
                                message.floor = reader.int32();
                                break;
                            }
                        case 32: {
                                message.isSpectatorFogOfWar = reader.bool();
                                break;
                            }
                        case 33: {
                                if (!(message.dealerCards && message.dealerCards.length))
                                    message.dealerCards = [];
                                message.dealerCards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 34: {
                                message.winningRouletteNumber = reader.uint32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtTableSnapshot.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        switch (message.state) {
                        default:
                            return "state: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                            break;
                        }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        if (!$util.isInteger(message.nonce) && !(message.nonce && $util.isInteger(message.nonce.low) && $util.isInteger(message.nonce.high)))
                            return "nonce: integer|Long expected";
                    if (message.bootAmount != null && Object.hasOwnProperty.call(message, "bootAmount"))
                        if (!$util.isInteger(message.bootAmount) && !(message.bootAmount && $util.isInteger(message.bootAmount.low) && $util.isInteger(message.bootAmount.high)))
                            return "bootAmount: integer|Long expected";
                    if (message.pot != null && Object.hasOwnProperty.call(message, "pot"))
                        if (!$util.isInteger(message.pot) && !(message.pot && $util.isInteger(message.pot.low) && $util.isInteger(message.pot.high)))
                            return "pot: integer|Long expected";
                    if (message.currentBlindStake != null && Object.hasOwnProperty.call(message, "currentBlindStake"))
                        if (!$util.isInteger(message.currentBlindStake) && !(message.currentBlindStake && $util.isInteger(message.currentBlindStake.low) && $util.isInteger(message.currentBlindStake.high)))
                            return "currentBlindStake: integer|Long expected";
                    if (message.dealerSeatIndex != null && Object.hasOwnProperty.call(message, "dealerSeatIndex"))
                        if (!$util.isInteger(message.dealerSeatIndex))
                            return "dealerSeatIndex: integer expected";
                    if (message.activeSeatIndex != null && Object.hasOwnProperty.call(message, "activeSeatIndex"))
                        if (!$util.isInteger(message.activeSeatIndex))
                            return "activeSeatIndex: integer expected";
                    if (message.turnExpiresAtMs != null && Object.hasOwnProperty.call(message, "turnExpiresAtMs"))
                        if (!$util.isInteger(message.turnExpiresAtMs) && !(message.turnExpiresAtMs && $util.isInteger(message.turnExpiresAtMs.low) && $util.isInteger(message.turnExpiresAtMs.high)))
                            return "turnExpiresAtMs: integer|Long expected";
                    if (message.turnRemainingMs != null && Object.hasOwnProperty.call(message, "turnRemainingMs"))
                        if (!$util.isInteger(message.turnRemainingMs) && !(message.turnRemainingMs && $util.isInteger(message.turnRemainingMs.low) && $util.isInteger(message.turnRemainingMs.high)))
                            return "turnRemainingMs: integer|Long expected";
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        if (!$util.isString(message.serverSeedHash))
                            return "serverSeedHash: string expected";
                    if (message.seats != null && Object.hasOwnProperty.call(message, "seats")) {
                        if (!Array.isArray(message.seats))
                            return "seats: array expected";
                        for (let i = 0; i < message.seats.length; ++i) {
                            let error = $root.velvet_noir.table.v1.SeatSnapshot.verify(message.seats[i], long + 1);
                            if (error)
                                return "seats." + error;
                        }
                    }
                    if (message.sideshow != null && Object.hasOwnProperty.call(message, "sideshow")) {
                        let error = $root.velvet_noir.table.v1.SideshowSnapshot.verify(message.sideshow, long + 1);
                        if (error)
                            return "sideshow." + error;
                    }
                    if (message.spectatorCount != null && Object.hasOwnProperty.call(message, "spectatorCount"))
                        if (!$util.isInteger(message.spectatorCount))
                            return "spectatorCount: integer expected";
                    if (message.maxSeats != null && Object.hasOwnProperty.call(message, "maxSeats"))
                        if (!$util.isInteger(message.maxSeats))
                            return "maxSeats: integer expected";
                    if (message.maxBlindTurns != null && Object.hasOwnProperty.call(message, "maxBlindTurns"))
                        if (!$util.isInteger(message.maxBlindTurns))
                            return "maxBlindTurns: integer expected";
                    if (message.maxBlindStake != null && Object.hasOwnProperty.call(message, "maxBlindStake"))
                        if (!$util.isInteger(message.maxBlindStake) && !(message.maxBlindStake && $util.isInteger(message.maxBlindStake.low) && $util.isInteger(message.maxBlindStake.high)))
                            return "maxBlindStake: integer|Long expected";
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        switch (message.gameType) {
                        default:
                            return "gameType: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.street != null && Object.hasOwnProperty.call(message, "street"))
                        switch (message.street) {
                        default:
                            return "street: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                            break;
                        }
                    if (message.communityCards != null && Object.hasOwnProperty.call(message, "communityCards")) {
                        if (!Array.isArray(message.communityCards))
                            return "communityCards: array expected";
                        for (let i = 0; i < message.communityCards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.communityCards[i], long + 1);
                            if (error)
                                return "communityCards." + error;
                        }
                    }
                    if (message.smallBlind != null && Object.hasOwnProperty.call(message, "smallBlind"))
                        if (!$util.isInteger(message.smallBlind) && !(message.smallBlind && $util.isInteger(message.smallBlind.low) && $util.isInteger(message.smallBlind.high)))
                            return "smallBlind: integer|Long expected";
                    if (message.bigBlind != null && Object.hasOwnProperty.call(message, "bigBlind"))
                        if (!$util.isInteger(message.bigBlind) && !(message.bigBlind && $util.isInteger(message.bigBlind.low) && $util.isInteger(message.bigBlind.high)))
                            return "bigBlind: integer|Long expected";
                    if (message.currentStreetBet != null && Object.hasOwnProperty.call(message, "currentStreetBet"))
                        if (!$util.isInteger(message.currentStreetBet) && !(message.currentStreetBet && $util.isInteger(message.currentStreetBet.low) && $util.isInteger(message.currentStreetBet.high)))
                            return "currentStreetBet: integer|Long expected";
                    if (message.minRaise != null && Object.hasOwnProperty.call(message, "minRaise"))
                        if (!$util.isInteger(message.minRaise) && !(message.minRaise && $util.isInteger(message.minRaise.low) && $util.isInteger(message.minRaise.high)))
                            return "minRaise: integer|Long expected";
                    if (message.smallBlindSeatIndex != null && Object.hasOwnProperty.call(message, "smallBlindSeatIndex"))
                        if (!$util.isInteger(message.smallBlindSeatIndex))
                            return "smallBlindSeatIndex: integer expected";
                    if (message.bigBlindSeatIndex != null && Object.hasOwnProperty.call(message, "bigBlindSeatIndex"))
                        if (!$util.isInteger(message.bigBlindSeatIndex))
                            return "bigBlindSeatIndex: integer expected";
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        if (!$util.isString(message.roomCode))
                            return "roomCode: string expected";
                    if (message.dealerStatus != null && Object.hasOwnProperty.call(message, "dealerStatus"))
                        if (!$util.isString(message.dealerStatus))
                            return "dealerStatus: string expected";
                    if (message.teenPattiVariant != null && Object.hasOwnProperty.call(message, "teenPattiVariant"))
                        switch (message.teenPattiVariant) {
                        default:
                            return "teenPattiVariant: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.hukamWildCard != null && Object.hasOwnProperty.call(message, "hukamWildCard")) {
                        let error = $root.velvet_noir.table.v1.Card.verify(message.hukamWildCard, long + 1);
                        if (error)
                            return "hukamWildCard." + error;
                    }
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        switch (message.floor) {
                        default:
                            return "floor: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    if (message.isSpectatorFogOfWar != null && Object.hasOwnProperty.call(message, "isSpectatorFogOfWar"))
                        if (typeof message.isSpectatorFogOfWar !== "boolean")
                            return "isSpectatorFogOfWar: boolean expected";
                    if (message.dealerCards != null && Object.hasOwnProperty.call(message, "dealerCards")) {
                        if (!Array.isArray(message.dealerCards))
                            return "dealerCards: array expected";
                        for (let i = 0; i < message.dealerCards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.dealerCards[i], long + 1);
                            if (error)
                                return "dealerCards." + error;
                        }
                    }
                    if (message.winningRouletteNumber != null && Object.hasOwnProperty.call(message, "winningRouletteNumber"))
                        if (!$util.isInteger(message.winningRouletteNumber))
                            return "winningRouletteNumber: integer expected";
                    return null;
                };

                EvtTableSnapshot.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtTableSnapshot)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtTableSnapshot();
                    switch (object.state) {
                    default:
                        if (typeof object.state === "number") {
                            message.state = object.state;
                            break;
                        }
                        break;
                    case "STATE_UNSPECIFIED":
                    case 0:
                        message.state = 0;
                        break;
                    case "IDLE":
                    case 1:
                        message.state = 1;
                        break;
                    case "BOOT_COLLECTION":
                    case 2:
                        message.state = 2;
                        break;
                    case "DEAL_3_CARDS":
                    case 3:
                        message.state = 3;
                        break;
                    case "BETTING_LOOP":
                    case 4:
                        message.state = 4;
                        break;
                    case "SIDESHOW_PENDING":
                    case 5:
                        message.state = 5;
                        break;
                    case "SHOWDOWN":
                    case 6:
                        message.state = 6;
                        break;
                    case "POT_SETTLEMENT":
                    case 7:
                        message.state = 7;
                        break;
                    }
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.nonce != null)
                        if ($util.Long)
                            message.nonce = $util.Long.fromValue(object.nonce, true);
                        else if (typeof object.nonce === "string")
                            message.nonce = parseInt(object.nonce, 10);
                        else if (typeof object.nonce === "number")
                            message.nonce = object.nonce;
                        else if (typeof object.nonce === "object")
                            message.nonce = new $util.LongBits(object.nonce.low >>> 0, object.nonce.high >>> 0).toNumber(true);
                    if (object.bootAmount != null)
                        if ($util.Long)
                            message.bootAmount = $util.Long.fromValue(object.bootAmount, false);
                        else if (typeof object.bootAmount === "string")
                            message.bootAmount = parseInt(object.bootAmount, 10);
                        else if (typeof object.bootAmount === "number")
                            message.bootAmount = object.bootAmount;
                        else if (typeof object.bootAmount === "object")
                            message.bootAmount = new $util.LongBits(object.bootAmount.low >>> 0, object.bootAmount.high >>> 0).toNumber();
                    if (object.pot != null)
                        if ($util.Long)
                            message.pot = $util.Long.fromValue(object.pot, false);
                        else if (typeof object.pot === "string")
                            message.pot = parseInt(object.pot, 10);
                        else if (typeof object.pot === "number")
                            message.pot = object.pot;
                        else if (typeof object.pot === "object")
                            message.pot = new $util.LongBits(object.pot.low >>> 0, object.pot.high >>> 0).toNumber();
                    if (object.currentBlindStake != null)
                        if ($util.Long)
                            message.currentBlindStake = $util.Long.fromValue(object.currentBlindStake, false);
                        else if (typeof object.currentBlindStake === "string")
                            message.currentBlindStake = parseInt(object.currentBlindStake, 10);
                        else if (typeof object.currentBlindStake === "number")
                            message.currentBlindStake = object.currentBlindStake;
                        else if (typeof object.currentBlindStake === "object")
                            message.currentBlindStake = new $util.LongBits(object.currentBlindStake.low >>> 0, object.currentBlindStake.high >>> 0).toNumber();
                    if (object.dealerSeatIndex != null)
                        message.dealerSeatIndex = object.dealerSeatIndex | 0;
                    if (object.activeSeatIndex != null)
                        message.activeSeatIndex = object.activeSeatIndex | 0;
                    if (object.turnExpiresAtMs != null)
                        if ($util.Long)
                            message.turnExpiresAtMs = $util.Long.fromValue(object.turnExpiresAtMs, false);
                        else if (typeof object.turnExpiresAtMs === "string")
                            message.turnExpiresAtMs = parseInt(object.turnExpiresAtMs, 10);
                        else if (typeof object.turnExpiresAtMs === "number")
                            message.turnExpiresAtMs = object.turnExpiresAtMs;
                        else if (typeof object.turnExpiresAtMs === "object")
                            message.turnExpiresAtMs = new $util.LongBits(object.turnExpiresAtMs.low >>> 0, object.turnExpiresAtMs.high >>> 0).toNumber();
                    if (object.turnRemainingMs != null)
                        if ($util.Long)
                            message.turnRemainingMs = $util.Long.fromValue(object.turnRemainingMs, false);
                        else if (typeof object.turnRemainingMs === "string")
                            message.turnRemainingMs = parseInt(object.turnRemainingMs, 10);
                        else if (typeof object.turnRemainingMs === "number")
                            message.turnRemainingMs = object.turnRemainingMs;
                        else if (typeof object.turnRemainingMs === "object")
                            message.turnRemainingMs = new $util.LongBits(object.turnRemainingMs.low >>> 0, object.turnRemainingMs.high >>> 0).toNumber();
                    if (object.serverSeedHash != null)
                        message.serverSeedHash = String(object.serverSeedHash);
                    if (object.seats) {
                        if (!Array.isArray(object.seats))
                            throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.seats: array expected");
                        message.seats = [];
                        for (let i = 0; i < object.seats.length; ++i) {
                            if (!$util.isObject(object.seats[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.seats: object expected");
                            message.seats[i] = $root.velvet_noir.table.v1.SeatSnapshot.fromObject(object.seats[i], long + 1);
                        }
                    }
                    if (object.sideshow != null) {
                        if (!$util.isObject(object.sideshow))
                            throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.sideshow: object expected");
                        message.sideshow = $root.velvet_noir.table.v1.SideshowSnapshot.fromObject(object.sideshow, long + 1);
                    }
                    if (object.spectatorCount != null)
                        message.spectatorCount = object.spectatorCount >>> 0;
                    if (object.maxSeats != null)
                        message.maxSeats = object.maxSeats >>> 0;
                    if (object.maxBlindTurns != null)
                        message.maxBlindTurns = object.maxBlindTurns >>> 0;
                    if (object.maxBlindStake != null)
                        if ($util.Long)
                            message.maxBlindStake = $util.Long.fromValue(object.maxBlindStake, false);
                        else if (typeof object.maxBlindStake === "string")
                            message.maxBlindStake = parseInt(object.maxBlindStake, 10);
                        else if (typeof object.maxBlindStake === "number")
                            message.maxBlindStake = object.maxBlindStake;
                        else if (typeof object.maxBlindStake === "object")
                            message.maxBlindStake = new $util.LongBits(object.maxBlindStake.low >>> 0, object.maxBlindStake.high >>> 0).toNumber();
                    switch (object.gameType) {
                    default:
                        if (typeof object.gameType === "number") {
                            message.gameType = object.gameType;
                            break;
                        }
                        break;
                    case "GAME_TYPE_UNSPECIFIED":
                    case 0:
                        message.gameType = 0;
                        break;
                    case "TEEN_PATTI":
                    case 1:
                        message.gameType = 1;
                        break;
                    case "TEXAS_HOLDEM":
                    case 2:
                        message.gameType = 2;
                        break;
                    case "BLACKJACK":
                    case 3:
                        message.gameType = 3;
                        break;
                    case "ROULETTE":
                    case 4:
                        message.gameType = 4;
                        break;
                    case "SLOTS":
                    case 5:
                        message.gameType = 5;
                        break;
                    }
                    switch (object.street) {
                    default:
                        if (typeof object.street === "number") {
                            message.street = object.street;
                            break;
                        }
                        break;
                    case "STREET_UNSPECIFIED":
                    case 0:
                        message.street = 0;
                        break;
                    case "PREFLOP":
                    case 1:
                        message.street = 1;
                        break;
                    case "FLOP":
                    case 2:
                        message.street = 2;
                        break;
                    case "TURN":
                    case 3:
                        message.street = 3;
                        break;
                    case "RIVER":
                    case 4:
                        message.street = 4;
                        break;
                    }
                    if (object.communityCards) {
                        if (!Array.isArray(object.communityCards))
                            throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.communityCards: array expected");
                        message.communityCards = [];
                        for (let i = 0; i < object.communityCards.length; ++i) {
                            if (!$util.isObject(object.communityCards[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.communityCards: object expected");
                            message.communityCards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.communityCards[i], long + 1);
                        }
                    }
                    if (object.smallBlind != null)
                        if ($util.Long)
                            message.smallBlind = $util.Long.fromValue(object.smallBlind, false);
                        else if (typeof object.smallBlind === "string")
                            message.smallBlind = parseInt(object.smallBlind, 10);
                        else if (typeof object.smallBlind === "number")
                            message.smallBlind = object.smallBlind;
                        else if (typeof object.smallBlind === "object")
                            message.smallBlind = new $util.LongBits(object.smallBlind.low >>> 0, object.smallBlind.high >>> 0).toNumber();
                    if (object.bigBlind != null)
                        if ($util.Long)
                            message.bigBlind = $util.Long.fromValue(object.bigBlind, false);
                        else if (typeof object.bigBlind === "string")
                            message.bigBlind = parseInt(object.bigBlind, 10);
                        else if (typeof object.bigBlind === "number")
                            message.bigBlind = object.bigBlind;
                        else if (typeof object.bigBlind === "object")
                            message.bigBlind = new $util.LongBits(object.bigBlind.low >>> 0, object.bigBlind.high >>> 0).toNumber();
                    if (object.currentStreetBet != null)
                        if ($util.Long)
                            message.currentStreetBet = $util.Long.fromValue(object.currentStreetBet, false);
                        else if (typeof object.currentStreetBet === "string")
                            message.currentStreetBet = parseInt(object.currentStreetBet, 10);
                        else if (typeof object.currentStreetBet === "number")
                            message.currentStreetBet = object.currentStreetBet;
                        else if (typeof object.currentStreetBet === "object")
                            message.currentStreetBet = new $util.LongBits(object.currentStreetBet.low >>> 0, object.currentStreetBet.high >>> 0).toNumber();
                    if (object.minRaise != null)
                        if ($util.Long)
                            message.minRaise = $util.Long.fromValue(object.minRaise, false);
                        else if (typeof object.minRaise === "string")
                            message.minRaise = parseInt(object.minRaise, 10);
                        else if (typeof object.minRaise === "number")
                            message.minRaise = object.minRaise;
                        else if (typeof object.minRaise === "object")
                            message.minRaise = new $util.LongBits(object.minRaise.low >>> 0, object.minRaise.high >>> 0).toNumber();
                    if (object.smallBlindSeatIndex != null)
                        message.smallBlindSeatIndex = object.smallBlindSeatIndex | 0;
                    if (object.bigBlindSeatIndex != null)
                        message.bigBlindSeatIndex = object.bigBlindSeatIndex | 0;
                    if (object.roomCode != null)
                        message.roomCode = String(object.roomCode);
                    if (object.dealerStatus != null)
                        message.dealerStatus = String(object.dealerStatus);
                    switch (object.teenPattiVariant) {
                    default:
                        if (typeof object.teenPattiVariant === "number") {
                            message.teenPattiVariant = object.teenPattiVariant;
                            break;
                        }
                        break;
                    case "TEEN_PATTI_VARIANT_UNSPECIFIED":
                    case 0:
                        message.teenPattiVariant = 0;
                        break;
                    case "CLASSIC":
                    case 1:
                        message.teenPattiVariant = 1;
                        break;
                    case "MUFLIS":
                    case 2:
                        message.teenPattiVariant = 2;
                        break;
                    case "AK47":
                    case 3:
                        message.teenPattiVariant = 3;
                        break;
                    case "NINE_NINE_NINE":
                    case 4:
                        message.teenPattiVariant = 4;
                        break;
                    case "HUKAM":
                    case 5:
                        message.teenPattiVariant = 5;
                        break;
                    }
                    if (object.hukamWildCard != null) {
                        if (!$util.isObject(object.hukamWildCard))
                            throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.hukamWildCard: object expected");
                        message.hukamWildCard = $root.velvet_noir.table.v1.Card.fromObject(object.hukamWildCard, long + 1);
                    }
                    switch (object.floor) {
                    default:
                        if (typeof object.floor === "number") {
                            message.floor = object.floor;
                            break;
                        }
                        break;
                    case "FLOOR_UNSPECIFIED":
                    case 0:
                        message.floor = 0;
                        break;
                    case "VELVET_PARLOR":
                    case 1:
                        message.floor = 1;
                        break;
                    case "NEON_PIT":
                    case 2:
                        message.floor = 2;
                        break;
                    case "CRIMSON_PENTHOUSE":
                    case 3:
                        message.floor = 3;
                        break;
                    }
                    if (object.isSpectatorFogOfWar != null)
                        message.isSpectatorFogOfWar = Boolean(object.isSpectatorFogOfWar);
                    if (object.dealerCards) {
                        if (!Array.isArray(object.dealerCards))
                            throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.dealerCards: array expected");
                        message.dealerCards = [];
                        for (let i = 0; i < object.dealerCards.length; ++i) {
                            if (!$util.isObject(object.dealerCards[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtTableSnapshot.dealerCards: object expected");
                            message.dealerCards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.dealerCards[i], long + 1);
                        }
                    }
                    if (object.winningRouletteNumber != null)
                        message.winningRouletteNumber = object.winningRouletteNumber >>> 0;
                    return message;
                };

                EvtTableSnapshot.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.seats = [];
                        object.communityCards = [];
                        object.dealerCards = [];
                    }
                    if (options.defaults) {
                        object.state = options.enums === String ? "STATE_UNSPECIFIED" : 0;
                        object.handId = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, true);
                            object.nonce = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.nonce = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.bootAmount = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.bootAmount = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.pot = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.pot = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.currentBlindStake = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.currentBlindStake = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.dealerSeatIndex = 0;
                        object.activeSeatIndex = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.turnExpiresAtMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.turnExpiresAtMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.turnRemainingMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.turnRemainingMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.serverSeedHash = "";
                        object.sideshow = null;
                        object.spectatorCount = 0;
                        object.maxSeats = 0;
                        object.maxBlindTurns = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.maxBlindStake = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.maxBlindStake = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.gameType = options.enums === String ? "GAME_TYPE_UNSPECIFIED" : 0;
                        object.street = options.enums === String ? "STREET_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.smallBlind = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.smallBlind = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.bigBlind = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.bigBlind = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.currentStreetBet = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.currentStreetBet = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.minRaise = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.minRaise = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.smallBlindSeatIndex = 0;
                        object.bigBlindSeatIndex = 0;
                        object.roomCode = "";
                        object.dealerStatus = "";
                        object.teenPattiVariant = options.enums === String ? "TEEN_PATTI_VARIANT_UNSPECIFIED" : 0;
                        object.hukamWildCard = null;
                        object.floor = options.enums === String ? "FLOOR_UNSPECIFIED" : 0;
                        object.isSpectatorFogOfWar = false;
                        object.winningRouletteNumber = 0;
                    }
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        object.state = options.enums === String ? $root.velvet_noir.table.v1.TeenPattiState[message.state] === undefined ? message.state : $root.velvet_noir.table.v1.TeenPattiState[message.state] : message.state;
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.nonce != null && Object.hasOwnProperty.call(message, "nonce"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.nonce = typeof message.nonce === "number" ? BigInt(message.nonce) : $util.Long.fromBits(message.nonce.low >>> 0, message.nonce.high >>> 0, true).toBigInt();
                        else if (typeof message.nonce === "number")
                            object.nonce = options.longs === String ? String(message.nonce) : message.nonce;
                        else
                            object.nonce = options.longs === String ? $util.Long.prototype.toString.call(message.nonce) : options.longs === Number ? new $util.LongBits(message.nonce.low >>> 0, message.nonce.high >>> 0).toNumber(true) : message.nonce;
                    if (message.bootAmount != null && Object.hasOwnProperty.call(message, "bootAmount"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.bootAmount = typeof message.bootAmount === "number" ? BigInt(message.bootAmount) : $util.Long.fromBits(message.bootAmount.low >>> 0, message.bootAmount.high >>> 0, false).toBigInt();
                        else if (typeof message.bootAmount === "number")
                            object.bootAmount = options.longs === String ? String(message.bootAmount) : message.bootAmount;
                        else
                            object.bootAmount = options.longs === String ? $util.Long.prototype.toString.call(message.bootAmount) : options.longs === Number ? new $util.LongBits(message.bootAmount.low >>> 0, message.bootAmount.high >>> 0).toNumber() : message.bootAmount;
                    if (message.pot != null && Object.hasOwnProperty.call(message, "pot"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.pot = typeof message.pot === "number" ? BigInt(message.pot) : $util.Long.fromBits(message.pot.low >>> 0, message.pot.high >>> 0, false).toBigInt();
                        else if (typeof message.pot === "number")
                            object.pot = options.longs === String ? String(message.pot) : message.pot;
                        else
                            object.pot = options.longs === String ? $util.Long.prototype.toString.call(message.pot) : options.longs === Number ? new $util.LongBits(message.pot.low >>> 0, message.pot.high >>> 0).toNumber() : message.pot;
                    if (message.currentBlindStake != null && Object.hasOwnProperty.call(message, "currentBlindStake"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.currentBlindStake = typeof message.currentBlindStake === "number" ? BigInt(message.currentBlindStake) : $util.Long.fromBits(message.currentBlindStake.low >>> 0, message.currentBlindStake.high >>> 0, false).toBigInt();
                        else if (typeof message.currentBlindStake === "number")
                            object.currentBlindStake = options.longs === String ? String(message.currentBlindStake) : message.currentBlindStake;
                        else
                            object.currentBlindStake = options.longs === String ? $util.Long.prototype.toString.call(message.currentBlindStake) : options.longs === Number ? new $util.LongBits(message.currentBlindStake.low >>> 0, message.currentBlindStake.high >>> 0).toNumber() : message.currentBlindStake;
                    if (message.dealerSeatIndex != null && Object.hasOwnProperty.call(message, "dealerSeatIndex"))
                        object.dealerSeatIndex = message.dealerSeatIndex;
                    if (message.activeSeatIndex != null && Object.hasOwnProperty.call(message, "activeSeatIndex"))
                        object.activeSeatIndex = message.activeSeatIndex;
                    if (message.turnExpiresAtMs != null && Object.hasOwnProperty.call(message, "turnExpiresAtMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.turnExpiresAtMs = typeof message.turnExpiresAtMs === "number" ? BigInt(message.turnExpiresAtMs) : $util.Long.fromBits(message.turnExpiresAtMs.low >>> 0, message.turnExpiresAtMs.high >>> 0, false).toBigInt();
                        else if (typeof message.turnExpiresAtMs === "number")
                            object.turnExpiresAtMs = options.longs === String ? String(message.turnExpiresAtMs) : message.turnExpiresAtMs;
                        else
                            object.turnExpiresAtMs = options.longs === String ? $util.Long.prototype.toString.call(message.turnExpiresAtMs) : options.longs === Number ? new $util.LongBits(message.turnExpiresAtMs.low >>> 0, message.turnExpiresAtMs.high >>> 0).toNumber() : message.turnExpiresAtMs;
                    if (message.turnRemainingMs != null && Object.hasOwnProperty.call(message, "turnRemainingMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.turnRemainingMs = typeof message.turnRemainingMs === "number" ? BigInt(message.turnRemainingMs) : $util.Long.fromBits(message.turnRemainingMs.low >>> 0, message.turnRemainingMs.high >>> 0, false).toBigInt();
                        else if (typeof message.turnRemainingMs === "number")
                            object.turnRemainingMs = options.longs === String ? String(message.turnRemainingMs) : message.turnRemainingMs;
                        else
                            object.turnRemainingMs = options.longs === String ? $util.Long.prototype.toString.call(message.turnRemainingMs) : options.longs === Number ? new $util.LongBits(message.turnRemainingMs.low >>> 0, message.turnRemainingMs.high >>> 0).toNumber() : message.turnRemainingMs;
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        object.serverSeedHash = message.serverSeedHash;
                    if (message.seats && message.seats.length) {
                        object.seats = [];
                        for (let j = 0; j < message.seats.length; ++j)
                            object.seats[j] = $root.velvet_noir.table.v1.SeatSnapshot.toObject(message.seats[j], options, q + 1);
                    }
                    if (message.sideshow != null && Object.hasOwnProperty.call(message, "sideshow"))
                        object.sideshow = $root.velvet_noir.table.v1.SideshowSnapshot.toObject(message.sideshow, options, q + 1);
                    if (message.spectatorCount != null && Object.hasOwnProperty.call(message, "spectatorCount"))
                        object.spectatorCount = message.spectatorCount;
                    if (message.maxSeats != null && Object.hasOwnProperty.call(message, "maxSeats"))
                        object.maxSeats = message.maxSeats;
                    if (message.maxBlindTurns != null && Object.hasOwnProperty.call(message, "maxBlindTurns"))
                        object.maxBlindTurns = message.maxBlindTurns;
                    if (message.maxBlindStake != null && Object.hasOwnProperty.call(message, "maxBlindStake"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.maxBlindStake = typeof message.maxBlindStake === "number" ? BigInt(message.maxBlindStake) : $util.Long.fromBits(message.maxBlindStake.low >>> 0, message.maxBlindStake.high >>> 0, false).toBigInt();
                        else if (typeof message.maxBlindStake === "number")
                            object.maxBlindStake = options.longs === String ? String(message.maxBlindStake) : message.maxBlindStake;
                        else
                            object.maxBlindStake = options.longs === String ? $util.Long.prototype.toString.call(message.maxBlindStake) : options.longs === Number ? new $util.LongBits(message.maxBlindStake.low >>> 0, message.maxBlindStake.high >>> 0).toNumber() : message.maxBlindStake;
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        object.gameType = options.enums === String ? $root.velvet_noir.table.v1.GameType[message.gameType] === undefined ? message.gameType : $root.velvet_noir.table.v1.GameType[message.gameType] : message.gameType;
                    if (message.street != null && Object.hasOwnProperty.call(message, "street"))
                        object.street = options.enums === String ? $root.velvet_noir.table.v1.HoldemStreet[message.street] === undefined ? message.street : $root.velvet_noir.table.v1.HoldemStreet[message.street] : message.street;
                    if (message.communityCards && message.communityCards.length) {
                        object.communityCards = [];
                        for (let j = 0; j < message.communityCards.length; ++j)
                            object.communityCards[j] = $root.velvet_noir.table.v1.Card.toObject(message.communityCards[j], options, q + 1);
                    }
                    if (message.smallBlind != null && Object.hasOwnProperty.call(message, "smallBlind"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.smallBlind = typeof message.smallBlind === "number" ? BigInt(message.smallBlind) : $util.Long.fromBits(message.smallBlind.low >>> 0, message.smallBlind.high >>> 0, false).toBigInt();
                        else if (typeof message.smallBlind === "number")
                            object.smallBlind = options.longs === String ? String(message.smallBlind) : message.smallBlind;
                        else
                            object.smallBlind = options.longs === String ? $util.Long.prototype.toString.call(message.smallBlind) : options.longs === Number ? new $util.LongBits(message.smallBlind.low >>> 0, message.smallBlind.high >>> 0).toNumber() : message.smallBlind;
                    if (message.bigBlind != null && Object.hasOwnProperty.call(message, "bigBlind"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.bigBlind = typeof message.bigBlind === "number" ? BigInt(message.bigBlind) : $util.Long.fromBits(message.bigBlind.low >>> 0, message.bigBlind.high >>> 0, false).toBigInt();
                        else if (typeof message.bigBlind === "number")
                            object.bigBlind = options.longs === String ? String(message.bigBlind) : message.bigBlind;
                        else
                            object.bigBlind = options.longs === String ? $util.Long.prototype.toString.call(message.bigBlind) : options.longs === Number ? new $util.LongBits(message.bigBlind.low >>> 0, message.bigBlind.high >>> 0).toNumber() : message.bigBlind;
                    if (message.currentStreetBet != null && Object.hasOwnProperty.call(message, "currentStreetBet"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.currentStreetBet = typeof message.currentStreetBet === "number" ? BigInt(message.currentStreetBet) : $util.Long.fromBits(message.currentStreetBet.low >>> 0, message.currentStreetBet.high >>> 0, false).toBigInt();
                        else if (typeof message.currentStreetBet === "number")
                            object.currentStreetBet = options.longs === String ? String(message.currentStreetBet) : message.currentStreetBet;
                        else
                            object.currentStreetBet = options.longs === String ? $util.Long.prototype.toString.call(message.currentStreetBet) : options.longs === Number ? new $util.LongBits(message.currentStreetBet.low >>> 0, message.currentStreetBet.high >>> 0).toNumber() : message.currentStreetBet;
                    if (message.minRaise != null && Object.hasOwnProperty.call(message, "minRaise"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.minRaise = typeof message.minRaise === "number" ? BigInt(message.minRaise) : $util.Long.fromBits(message.minRaise.low >>> 0, message.minRaise.high >>> 0, false).toBigInt();
                        else if (typeof message.minRaise === "number")
                            object.minRaise = options.longs === String ? String(message.minRaise) : message.minRaise;
                        else
                            object.minRaise = options.longs === String ? $util.Long.prototype.toString.call(message.minRaise) : options.longs === Number ? new $util.LongBits(message.minRaise.low >>> 0, message.minRaise.high >>> 0).toNumber() : message.minRaise;
                    if (message.smallBlindSeatIndex != null && Object.hasOwnProperty.call(message, "smallBlindSeatIndex"))
                        object.smallBlindSeatIndex = message.smallBlindSeatIndex;
                    if (message.bigBlindSeatIndex != null && Object.hasOwnProperty.call(message, "bigBlindSeatIndex"))
                        object.bigBlindSeatIndex = message.bigBlindSeatIndex;
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        object.roomCode = message.roomCode;
                    if (message.dealerStatus != null && Object.hasOwnProperty.call(message, "dealerStatus"))
                        object.dealerStatus = message.dealerStatus;
                    if (message.teenPattiVariant != null && Object.hasOwnProperty.call(message, "teenPattiVariant"))
                        object.teenPattiVariant = options.enums === String ? $root.velvet_noir.table.v1.TeenPattiVariant[message.teenPattiVariant] === undefined ? message.teenPattiVariant : $root.velvet_noir.table.v1.TeenPattiVariant[message.teenPattiVariant] : message.teenPattiVariant;
                    if (message.hukamWildCard != null && Object.hasOwnProperty.call(message, "hukamWildCard"))
                        object.hukamWildCard = $root.velvet_noir.table.v1.Card.toObject(message.hukamWildCard, options, q + 1);
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        object.floor = options.enums === String ? $root.velvet_noir.table.v1.CasinoFloor[message.floor] === undefined ? message.floor : $root.velvet_noir.table.v1.CasinoFloor[message.floor] : message.floor;
                    if (message.isSpectatorFogOfWar != null && Object.hasOwnProperty.call(message, "isSpectatorFogOfWar"))
                        object.isSpectatorFogOfWar = message.isSpectatorFogOfWar;
                    if (message.dealerCards && message.dealerCards.length) {
                        object.dealerCards = [];
                        for (let j = 0; j < message.dealerCards.length; ++j)
                            object.dealerCards[j] = $root.velvet_noir.table.v1.Card.toObject(message.dealerCards[j], options, q + 1);
                    }
                    if (message.winningRouletteNumber != null && Object.hasOwnProperty.call(message, "winningRouletteNumber"))
                        object.winningRouletteNumber = message.winningRouletteNumber;
                    return object;
                };

                EvtTableSnapshot.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtTableSnapshot.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtTableSnapshot";
                };

                return EvtTableSnapshot;
            })();

            v1.EvtSideshowPrompt = (function() {

                function EvtSideshowPrompt(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtSideshowPrompt.prototype.handId = "";
                EvtSideshowPrompt.prototype.requesterSeatIndex = 0;
                EvtSideshowPrompt.prototype.targetSeatIndex = 0;
                EvtSideshowPrompt.prototype.expiresAtMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                EvtSideshowPrompt.create = function create(properties) {
                    return new EvtSideshowPrompt(properties);
                };

                EvtSideshowPrompt.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(10).string(message.handId);
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        writer.uint32(16).uint32(message.requesterSeatIndex);
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        writer.uint32(24).uint32(message.targetSeatIndex);
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        writer.uint32(32).int64(message.expiresAtMs);
                    return writer;
                };

                EvtSideshowPrompt.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtSideshowPrompt();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handId = reader.string();
                                break;
                            }
                        case 2: {
                                message.requesterSeatIndex = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.targetSeatIndex = reader.uint32();
                                break;
                            }
                        case 4: {
                                message.expiresAtMs = reader.int64();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtSideshowPrompt.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        if (!$util.isInteger(message.requesterSeatIndex))
                            return "requesterSeatIndex: integer expected";
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        if (!$util.isInteger(message.targetSeatIndex))
                            return "targetSeatIndex: integer expected";
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        if (!$util.isInteger(message.expiresAtMs) && !(message.expiresAtMs && $util.isInteger(message.expiresAtMs.low) && $util.isInteger(message.expiresAtMs.high)))
                            return "expiresAtMs: integer|Long expected";
                    return null;
                };

                EvtSideshowPrompt.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtSideshowPrompt)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtSideshowPrompt: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtSideshowPrompt();
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.requesterSeatIndex != null)
                        message.requesterSeatIndex = object.requesterSeatIndex >>> 0;
                    if (object.targetSeatIndex != null)
                        message.targetSeatIndex = object.targetSeatIndex >>> 0;
                    if (object.expiresAtMs != null)
                        if ($util.Long)
                            message.expiresAtMs = $util.Long.fromValue(object.expiresAtMs, false);
                        else if (typeof object.expiresAtMs === "string")
                            message.expiresAtMs = parseInt(object.expiresAtMs, 10);
                        else if (typeof object.expiresAtMs === "number")
                            message.expiresAtMs = object.expiresAtMs;
                        else if (typeof object.expiresAtMs === "object")
                            message.expiresAtMs = new $util.LongBits(object.expiresAtMs.low >>> 0, object.expiresAtMs.high >>> 0).toNumber();
                    return message;
                };

                EvtSideshowPrompt.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.handId = "";
                        object.requesterSeatIndex = 0;
                        object.targetSeatIndex = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.expiresAtMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.expiresAtMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        object.requesterSeatIndex = message.requesterSeatIndex;
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        object.targetSeatIndex = message.targetSeatIndex;
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.expiresAtMs = typeof message.expiresAtMs === "number" ? BigInt(message.expiresAtMs) : $util.Long.fromBits(message.expiresAtMs.low >>> 0, message.expiresAtMs.high >>> 0, false).toBigInt();
                        else if (typeof message.expiresAtMs === "number")
                            object.expiresAtMs = options.longs === String ? String(message.expiresAtMs) : message.expiresAtMs;
                        else
                            object.expiresAtMs = options.longs === String ? $util.Long.prototype.toString.call(message.expiresAtMs) : options.longs === Number ? new $util.LongBits(message.expiresAtMs.low >>> 0, message.expiresAtMs.high >>> 0).toNumber() : message.expiresAtMs;
                    return object;
                };

                EvtSideshowPrompt.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtSideshowPrompt.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtSideshowPrompt";
                };

                return EvtSideshowPrompt;
            })();

            v1.EvtSideshowResolved = (function() {

                function EvtSideshowResolved(properties) {
                    this.requesterCards = [];
                    this.targetCards = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtSideshowResolved.prototype.handId = "";
                EvtSideshowResolved.prototype.requesterSeatIndex = 0;
                EvtSideshowResolved.prototype.targetSeatIndex = 0;
                EvtSideshowResolved.prototype.accepted = false;
                EvtSideshowResolved.prototype.winnerSeatIndex = 0;
                EvtSideshowResolved.prototype.loserSeatIndex = 0;
                EvtSideshowResolved.prototype.requesterCards = $util.emptyArray;
                EvtSideshowResolved.prototype.targetCards = $util.emptyArray;

                EvtSideshowResolved.create = function create(properties) {
                    return new EvtSideshowResolved(properties);
                };

                EvtSideshowResolved.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(10).string(message.handId);
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        writer.uint32(16).uint32(message.requesterSeatIndex);
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        writer.uint32(24).uint32(message.targetSeatIndex);
                    if (message.accepted != null && Object.hasOwnProperty.call(message, "accepted"))
                        writer.uint32(32).bool(message.accepted);
                    if (message.winnerSeatIndex != null && Object.hasOwnProperty.call(message, "winnerSeatIndex"))
                        writer.uint32(40).int32(message.winnerSeatIndex);
                    if (message.loserSeatIndex != null && Object.hasOwnProperty.call(message, "loserSeatIndex"))
                        writer.uint32(48).int32(message.loserSeatIndex);
                    if (message.requesterCards != null && message.requesterCards.length)
                        for (let i = 0; i < message.requesterCards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.requesterCards[i], writer.uint32(58).fork(), q + 1).ldelim();
                    if (message.targetCards != null && message.targetCards.length)
                        for (let i = 0; i < message.targetCards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.targetCards[i], writer.uint32(66).fork(), q + 1).ldelim();
                    return writer;
                };

                EvtSideshowResolved.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtSideshowResolved();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handId = reader.string();
                                break;
                            }
                        case 2: {
                                message.requesterSeatIndex = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.targetSeatIndex = reader.uint32();
                                break;
                            }
                        case 4: {
                                message.accepted = reader.bool();
                                break;
                            }
                        case 5: {
                                message.winnerSeatIndex = reader.int32();
                                break;
                            }
                        case 6: {
                                message.loserSeatIndex = reader.int32();
                                break;
                            }
                        case 7: {
                                if (!(message.requesterCards && message.requesterCards.length))
                                    message.requesterCards = [];
                                message.requesterCards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 8: {
                                if (!(message.targetCards && message.targetCards.length))
                                    message.targetCards = [];
                                message.targetCards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtSideshowResolved.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        if (!$util.isInteger(message.requesterSeatIndex))
                            return "requesterSeatIndex: integer expected";
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        if (!$util.isInteger(message.targetSeatIndex))
                            return "targetSeatIndex: integer expected";
                    if (message.accepted != null && Object.hasOwnProperty.call(message, "accepted"))
                        if (typeof message.accepted !== "boolean")
                            return "accepted: boolean expected";
                    if (message.winnerSeatIndex != null && Object.hasOwnProperty.call(message, "winnerSeatIndex"))
                        if (!$util.isInteger(message.winnerSeatIndex))
                            return "winnerSeatIndex: integer expected";
                    if (message.loserSeatIndex != null && Object.hasOwnProperty.call(message, "loserSeatIndex"))
                        if (!$util.isInteger(message.loserSeatIndex))
                            return "loserSeatIndex: integer expected";
                    if (message.requesterCards != null && Object.hasOwnProperty.call(message, "requesterCards")) {
                        if (!Array.isArray(message.requesterCards))
                            return "requesterCards: array expected";
                        for (let i = 0; i < message.requesterCards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.requesterCards[i], long + 1);
                            if (error)
                                return "requesterCards." + error;
                        }
                    }
                    if (message.targetCards != null && Object.hasOwnProperty.call(message, "targetCards")) {
                        if (!Array.isArray(message.targetCards))
                            return "targetCards: array expected";
                        for (let i = 0; i < message.targetCards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.targetCards[i], long + 1);
                            if (error)
                                return "targetCards." + error;
                        }
                    }
                    return null;
                };

                EvtSideshowResolved.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtSideshowResolved)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtSideshowResolved: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtSideshowResolved();
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.requesterSeatIndex != null)
                        message.requesterSeatIndex = object.requesterSeatIndex >>> 0;
                    if (object.targetSeatIndex != null)
                        message.targetSeatIndex = object.targetSeatIndex >>> 0;
                    if (object.accepted != null)
                        message.accepted = Boolean(object.accepted);
                    if (object.winnerSeatIndex != null)
                        message.winnerSeatIndex = object.winnerSeatIndex | 0;
                    if (object.loserSeatIndex != null)
                        message.loserSeatIndex = object.loserSeatIndex | 0;
                    if (object.requesterCards) {
                        if (!Array.isArray(object.requesterCards))
                            throw TypeError(".velvet_noir.table.v1.EvtSideshowResolved.requesterCards: array expected");
                        message.requesterCards = [];
                        for (let i = 0; i < object.requesterCards.length; ++i) {
                            if (!$util.isObject(object.requesterCards[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtSideshowResolved.requesterCards: object expected");
                            message.requesterCards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.requesterCards[i], long + 1);
                        }
                    }
                    if (object.targetCards) {
                        if (!Array.isArray(object.targetCards))
                            throw TypeError(".velvet_noir.table.v1.EvtSideshowResolved.targetCards: array expected");
                        message.targetCards = [];
                        for (let i = 0; i < object.targetCards.length; ++i) {
                            if (!$util.isObject(object.targetCards[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtSideshowResolved.targetCards: object expected");
                            message.targetCards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.targetCards[i], long + 1);
                        }
                    }
                    return message;
                };

                EvtSideshowResolved.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.requesterCards = [];
                        object.targetCards = [];
                    }
                    if (options.defaults) {
                        object.handId = "";
                        object.requesterSeatIndex = 0;
                        object.targetSeatIndex = 0;
                        object.accepted = false;
                        object.winnerSeatIndex = 0;
                        object.loserSeatIndex = 0;
                    }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.requesterSeatIndex != null && Object.hasOwnProperty.call(message, "requesterSeatIndex"))
                        object.requesterSeatIndex = message.requesterSeatIndex;
                    if (message.targetSeatIndex != null && Object.hasOwnProperty.call(message, "targetSeatIndex"))
                        object.targetSeatIndex = message.targetSeatIndex;
                    if (message.accepted != null && Object.hasOwnProperty.call(message, "accepted"))
                        object.accepted = message.accepted;
                    if (message.winnerSeatIndex != null && Object.hasOwnProperty.call(message, "winnerSeatIndex"))
                        object.winnerSeatIndex = message.winnerSeatIndex;
                    if (message.loserSeatIndex != null && Object.hasOwnProperty.call(message, "loserSeatIndex"))
                        object.loserSeatIndex = message.loserSeatIndex;
                    if (message.requesterCards && message.requesterCards.length) {
                        object.requesterCards = [];
                        for (let j = 0; j < message.requesterCards.length; ++j)
                            object.requesterCards[j] = $root.velvet_noir.table.v1.Card.toObject(message.requesterCards[j], options, q + 1);
                    }
                    if (message.targetCards && message.targetCards.length) {
                        object.targetCards = [];
                        for (let j = 0; j < message.targetCards.length; ++j)
                            object.targetCards[j] = $root.velvet_noir.table.v1.Card.toObject(message.targetCards[j], options, q + 1);
                    }
                    return object;
                };

                EvtSideshowResolved.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtSideshowResolved.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtSideshowResolved";
                };

                return EvtSideshowResolved;
            })();

            v1.PotAward = (function() {

                function PotAward(properties) {
                    this.winnerSeatIndices = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                PotAward.prototype.potIndex = 0;
                PotAward.prototype.amount = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                PotAward.prototype.winnerSeatIndices = $util.emptyArray;

                PotAward.create = function create(properties) {
                    return new PotAward(properties);
                };

                PotAward.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.potIndex != null && Object.hasOwnProperty.call(message, "potIndex"))
                        writer.uint32(8).uint32(message.potIndex);
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        writer.uint32(16).int64(message.amount);
                    if (message.winnerSeatIndices != null && message.winnerSeatIndices.length) {
                        writer.uint32(26).fork();
                        for (let i = 0; i < message.winnerSeatIndices.length; ++i)
                            writer.uint32(message.winnerSeatIndices[i]);
                        writer.ldelim();
                    }
                    return writer;
                };

                PotAward.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.PotAward();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.potIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                message.amount = reader.int64();
                                break;
                            }
                        case 3: {
                                if (!(message.winnerSeatIndices && message.winnerSeatIndices.length))
                                    message.winnerSeatIndices = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    if (end2 > reader.len)
                                        throw RangeError("index out of range");
                                    reader.len = end2;
                                    while (reader.pos < end2)
                                        message.winnerSeatIndices.push(reader.uint32());
                                    if (reader.pos !== end2)
                                        throw RangeError("index out of range");
                                    reader.len = end;
                                } else
                                    message.winnerSeatIndices.push(reader.uint32());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                PotAward.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.potIndex != null && Object.hasOwnProperty.call(message, "potIndex"))
                        if (!$util.isInteger(message.potIndex))
                            return "potIndex: integer expected";
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        if (!$util.isInteger(message.amount) && !(message.amount && $util.isInteger(message.amount.low) && $util.isInteger(message.amount.high)))
                            return "amount: integer|Long expected";
                    if (message.winnerSeatIndices != null && Object.hasOwnProperty.call(message, "winnerSeatIndices")) {
                        if (!Array.isArray(message.winnerSeatIndices))
                            return "winnerSeatIndices: array expected";
                        for (let i = 0; i < message.winnerSeatIndices.length; ++i)
                            if (!$util.isInteger(message.winnerSeatIndices[i]))
                                return "winnerSeatIndices: integer[] expected";
                    }
                    return null;
                };

                PotAward.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.PotAward)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.PotAward: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.PotAward();
                    if (object.potIndex != null)
                        message.potIndex = object.potIndex >>> 0;
                    if (object.amount != null)
                        if ($util.Long)
                            message.amount = $util.Long.fromValue(object.amount, false);
                        else if (typeof object.amount === "string")
                            message.amount = parseInt(object.amount, 10);
                        else if (typeof object.amount === "number")
                            message.amount = object.amount;
                        else if (typeof object.amount === "object")
                            message.amount = new $util.LongBits(object.amount.low >>> 0, object.amount.high >>> 0).toNumber();
                    if (object.winnerSeatIndices) {
                        if (!Array.isArray(object.winnerSeatIndices))
                            throw TypeError(".velvet_noir.table.v1.PotAward.winnerSeatIndices: array expected");
                        message.winnerSeatIndices = [];
                        for (let i = 0; i < object.winnerSeatIndices.length; ++i)
                            message.winnerSeatIndices[i] = object.winnerSeatIndices[i] >>> 0;
                    }
                    return message;
                };

                PotAward.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.winnerSeatIndices = [];
                    if (options.defaults) {
                        object.potIndex = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.amount = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.amount = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    }
                    if (message.potIndex != null && Object.hasOwnProperty.call(message, "potIndex"))
                        object.potIndex = message.potIndex;
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.amount = typeof message.amount === "number" ? BigInt(message.amount) : $util.Long.fromBits(message.amount.low >>> 0, message.amount.high >>> 0, false).toBigInt();
                        else if (typeof message.amount === "number")
                            object.amount = options.longs === String ? String(message.amount) : message.amount;
                        else
                            object.amount = options.longs === String ? $util.Long.prototype.toString.call(message.amount) : options.longs === Number ? new $util.LongBits(message.amount.low >>> 0, message.amount.high >>> 0).toNumber() : message.amount;
                    if (message.winnerSeatIndices && message.winnerSeatIndices.length) {
                        object.winnerSeatIndices = [];
                        for (let j = 0; j < message.winnerSeatIndices.length; ++j)
                            object.winnerSeatIndices[j] = message.winnerSeatIndices[j];
                    }
                    return object;
                };

                PotAward.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                PotAward.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.PotAward";
                };

                return PotAward;
            })();

            v1.ShowdownHand = (function() {

                function ShowdownHand(properties) {
                    this.cards = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ShowdownHand.prototype.seatIndex = 0;
                ShowdownHand.prototype.playerId = "";
                ShowdownHand.prototype.cards = $util.emptyArray;
                ShowdownHand.prototype.handCategory = "";
                ShowdownHand.prototype.handScore = 0;

                ShowdownHand.create = function create(properties) {
                    return new ShowdownHand(properties);
                };

                ShowdownHand.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        writer.uint32(8).uint32(message.seatIndex);
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(18).string(message.playerId);
                    if (message.cards != null && message.cards.length)
                        for (let i = 0; i < message.cards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.cards[i], writer.uint32(26).fork(), q + 1).ldelim();
                    if (message.handCategory != null && Object.hasOwnProperty.call(message, "handCategory"))
                        writer.uint32(34).string(message.handCategory);
                    if (message.handScore != null && Object.hasOwnProperty.call(message, "handScore"))
                        writer.uint32(40).uint32(message.handScore);
                    return writer;
                };

                ShowdownHand.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ShowdownHand();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.seatIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 3: {
                                if (!(message.cards && message.cards.length))
                                    message.cards = [];
                                message.cards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 4: {
                                message.handCategory = reader.string();
                                break;
                            }
                        case 5: {
                                message.handScore = reader.uint32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ShowdownHand.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        if (!$util.isInteger(message.seatIndex))
                            return "seatIndex: integer expected";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.cards != null && Object.hasOwnProperty.call(message, "cards")) {
                        if (!Array.isArray(message.cards))
                            return "cards: array expected";
                        for (let i = 0; i < message.cards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.cards[i], long + 1);
                            if (error)
                                return "cards." + error;
                        }
                    }
                    if (message.handCategory != null && Object.hasOwnProperty.call(message, "handCategory"))
                        if (!$util.isString(message.handCategory))
                            return "handCategory: string expected";
                    if (message.handScore != null && Object.hasOwnProperty.call(message, "handScore"))
                        if (!$util.isInteger(message.handScore))
                            return "handScore: integer expected";
                    return null;
                };

                ShowdownHand.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ShowdownHand)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ShowdownHand: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ShowdownHand();
                    if (object.seatIndex != null)
                        message.seatIndex = object.seatIndex >>> 0;
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.cards) {
                        if (!Array.isArray(object.cards))
                            throw TypeError(".velvet_noir.table.v1.ShowdownHand.cards: array expected");
                        message.cards = [];
                        for (let i = 0; i < object.cards.length; ++i) {
                            if (!$util.isObject(object.cards[i]))
                                throw TypeError(".velvet_noir.table.v1.ShowdownHand.cards: object expected");
                            message.cards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.cards[i], long + 1);
                        }
                    }
                    if (object.handCategory != null)
                        message.handCategory = String(object.handCategory);
                    if (object.handScore != null)
                        message.handScore = object.handScore >>> 0;
                    return message;
                };

                ShowdownHand.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.cards = [];
                    if (options.defaults) {
                        object.seatIndex = 0;
                        object.playerId = "";
                        object.handCategory = "";
                        object.handScore = 0;
                    }
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        object.seatIndex = message.seatIndex;
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.cards && message.cards.length) {
                        object.cards = [];
                        for (let j = 0; j < message.cards.length; ++j)
                            object.cards[j] = $root.velvet_noir.table.v1.Card.toObject(message.cards[j], options, q + 1);
                    }
                    if (message.handCategory != null && Object.hasOwnProperty.call(message, "handCategory"))
                        object.handCategory = message.handCategory;
                    if (message.handScore != null && Object.hasOwnProperty.call(message, "handScore"))
                        object.handScore = message.handScore;
                    return object;
                };

                ShowdownHand.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ShowdownHand.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ShowdownHand";
                };

                return ShowdownHand;
            })();

            v1.EvtPotSettlement = (function() {

                function EvtPotSettlement(properties) {
                    this.awards = [];
                    this.showdownHands = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtPotSettlement.prototype.handId = "";
                EvtPotSettlement.prototype.awards = $util.emptyArray;
                EvtPotSettlement.prototype.showdownHands = $util.emptyArray;
                EvtPotSettlement.prototype.wonByFold = false;

                EvtPotSettlement.create = function create(properties) {
                    return new EvtPotSettlement(properties);
                };

                EvtPotSettlement.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(10).string(message.handId);
                    if (message.awards != null && message.awards.length)
                        for (let i = 0; i < message.awards.length; ++i)
                            $root.velvet_noir.table.v1.PotAward.encode(message.awards[i], writer.uint32(18).fork(), q + 1).ldelim();
                    if (message.showdownHands != null && message.showdownHands.length)
                        for (let i = 0; i < message.showdownHands.length; ++i)
                            $root.velvet_noir.table.v1.ShowdownHand.encode(message.showdownHands[i], writer.uint32(26).fork(), q + 1).ldelim();
                    if (message.wonByFold != null && Object.hasOwnProperty.call(message, "wonByFold"))
                        writer.uint32(32).bool(message.wonByFold);
                    return writer;
                };

                EvtPotSettlement.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtPotSettlement();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handId = reader.string();
                                break;
                            }
                        case 2: {
                                if (!(message.awards && message.awards.length))
                                    message.awards = [];
                                message.awards.push($root.velvet_noir.table.v1.PotAward.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 3: {
                                if (!(message.showdownHands && message.showdownHands.length))
                                    message.showdownHands = [];
                                message.showdownHands.push($root.velvet_noir.table.v1.ShowdownHand.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 4: {
                                message.wonByFold = reader.bool();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtPotSettlement.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.awards != null && Object.hasOwnProperty.call(message, "awards")) {
                        if (!Array.isArray(message.awards))
                            return "awards: array expected";
                        for (let i = 0; i < message.awards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.PotAward.verify(message.awards[i], long + 1);
                            if (error)
                                return "awards." + error;
                        }
                    }
                    if (message.showdownHands != null && Object.hasOwnProperty.call(message, "showdownHands")) {
                        if (!Array.isArray(message.showdownHands))
                            return "showdownHands: array expected";
                        for (let i = 0; i < message.showdownHands.length; ++i) {
                            let error = $root.velvet_noir.table.v1.ShowdownHand.verify(message.showdownHands[i], long + 1);
                            if (error)
                                return "showdownHands." + error;
                        }
                    }
                    if (message.wonByFold != null && Object.hasOwnProperty.call(message, "wonByFold"))
                        if (typeof message.wonByFold !== "boolean")
                            return "wonByFold: boolean expected";
                    return null;
                };

                EvtPotSettlement.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtPotSettlement)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtPotSettlement: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtPotSettlement();
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.awards) {
                        if (!Array.isArray(object.awards))
                            throw TypeError(".velvet_noir.table.v1.EvtPotSettlement.awards: array expected");
                        message.awards = [];
                        for (let i = 0; i < object.awards.length; ++i) {
                            if (!$util.isObject(object.awards[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtPotSettlement.awards: object expected");
                            message.awards[i] = $root.velvet_noir.table.v1.PotAward.fromObject(object.awards[i], long + 1);
                        }
                    }
                    if (object.showdownHands) {
                        if (!Array.isArray(object.showdownHands))
                            throw TypeError(".velvet_noir.table.v1.EvtPotSettlement.showdownHands: array expected");
                        message.showdownHands = [];
                        for (let i = 0; i < object.showdownHands.length; ++i) {
                            if (!$util.isObject(object.showdownHands[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtPotSettlement.showdownHands: object expected");
                            message.showdownHands[i] = $root.velvet_noir.table.v1.ShowdownHand.fromObject(object.showdownHands[i], long + 1);
                        }
                    }
                    if (object.wonByFold != null)
                        message.wonByFold = Boolean(object.wonByFold);
                    return message;
                };

                EvtPotSettlement.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.awards = [];
                        object.showdownHands = [];
                    }
                    if (options.defaults) {
                        object.handId = "";
                        object.wonByFold = false;
                    }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.awards && message.awards.length) {
                        object.awards = [];
                        for (let j = 0; j < message.awards.length; ++j)
                            object.awards[j] = $root.velvet_noir.table.v1.PotAward.toObject(message.awards[j], options, q + 1);
                    }
                    if (message.showdownHands && message.showdownHands.length) {
                        object.showdownHands = [];
                        for (let j = 0; j < message.showdownHands.length; ++j)
                            object.showdownHands[j] = $root.velvet_noir.table.v1.ShowdownHand.toObject(message.showdownHands[j], options, q + 1);
                    }
                    if (message.wonByFold != null && Object.hasOwnProperty.call(message, "wonByFold"))
                        object.wonByFold = message.wonByFold;
                    return object;
                };

                EvtPotSettlement.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtPotSettlement.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtPotSettlement";
                };

                return EvtPotSettlement;
            })();

            v1.EvtEmoteBroadcast = (function() {

                function EvtEmoteBroadcast(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtEmoteBroadcast.prototype.handId = "";
                EvtEmoteBroadcast.prototype.seatIndex = 0;
                EvtEmoteBroadcast.prototype.playerId = "";
                EvtEmoteBroadcast.prototype.displayName = "";
                EvtEmoteBroadcast.prototype.emoteCode = "";
                EvtEmoteBroadcast.prototype.message = "";
                EvtEmoteBroadcast.prototype.isBot = false;

                EvtEmoteBroadcast.create = function create(properties) {
                    return new EvtEmoteBroadcast(properties);
                };

                EvtEmoteBroadcast.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(10).string(message.handId);
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        writer.uint32(16).uint32(message.seatIndex);
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(26).string(message.playerId);
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        writer.uint32(34).string(message.displayName);
                    if (message.emoteCode != null && Object.hasOwnProperty.call(message, "emoteCode"))
                        writer.uint32(42).string(message.emoteCode);
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        writer.uint32(50).string(message.message);
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        writer.uint32(56).bool(message.isBot);
                    return writer;
                };

                EvtEmoteBroadcast.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtEmoteBroadcast();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handId = reader.string();
                                break;
                            }
                        case 2: {
                                message.seatIndex = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 4: {
                                message.displayName = reader.string();
                                break;
                            }
                        case 5: {
                                message.emoteCode = reader.string();
                                break;
                            }
                        case 6: {
                                message.message = reader.string();
                                break;
                            }
                        case 7: {
                                message.isBot = reader.bool();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtEmoteBroadcast.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        if (!$util.isInteger(message.seatIndex))
                            return "seatIndex: integer expected";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        if (!$util.isString(message.displayName))
                            return "displayName: string expected";
                    if (message.emoteCode != null && Object.hasOwnProperty.call(message, "emoteCode"))
                        if (!$util.isString(message.emoteCode))
                            return "emoteCode: string expected";
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        if (!$util.isString(message.message))
                            return "message: string expected";
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        if (typeof message.isBot !== "boolean")
                            return "isBot: boolean expected";
                    return null;
                };

                EvtEmoteBroadcast.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtEmoteBroadcast)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtEmoteBroadcast: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtEmoteBroadcast();
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.seatIndex != null)
                        message.seatIndex = object.seatIndex >>> 0;
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.displayName != null)
                        message.displayName = String(object.displayName);
                    if (object.emoteCode != null)
                        message.emoteCode = String(object.emoteCode);
                    if (object.message != null)
                        message.message = String(object.message);
                    if (object.isBot != null)
                        message.isBot = Boolean(object.isBot);
                    return message;
                };

                EvtEmoteBroadcast.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.handId = "";
                        object.seatIndex = 0;
                        object.playerId = "";
                        object.displayName = "";
                        object.emoteCode = "";
                        object.message = "";
                        object.isBot = false;
                    }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        object.seatIndex = message.seatIndex;
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        object.displayName = message.displayName;
                    if (message.emoteCode != null && Object.hasOwnProperty.call(message, "emoteCode"))
                        object.emoteCode = message.emoteCode;
                    if (message.message != null && Object.hasOwnProperty.call(message, "message"))
                        object.message = message.message;
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        object.isBot = message.isBot;
                    return object;
                };

                EvtEmoteBroadcast.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtEmoteBroadcast.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtEmoteBroadcast";
                };

                return EvtEmoteBroadcast;
            })();

            v1.EvtQueueUpdate = (function() {

                function EvtQueueUpdate(properties) {
                    this.queuedPlayerIds = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtQueueUpdate.prototype.tableId = "";
                EvtQueueUpdate.prototype.queuedPlayerIds = $util.emptyArray;
                EvtQueueUpdate.prototype.availableSeatIndex = 0;
                EvtQueueUpdate.prototype.nextPlayerId = "";
                EvtQueueUpdate.prototype.pagerExpiresAtMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtQueueUpdate.prototype.recommendedShardId = "";

                EvtQueueUpdate.create = function create(properties) {
                    return new EvtQueueUpdate(properties);
                };

                EvtQueueUpdate.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.queuedPlayerIds != null && message.queuedPlayerIds.length)
                        for (let i = 0; i < message.queuedPlayerIds.length; ++i)
                            writer.uint32(18).string(message.queuedPlayerIds[i]);
                    if (message.availableSeatIndex != null && Object.hasOwnProperty.call(message, "availableSeatIndex"))
                        writer.uint32(24).int32(message.availableSeatIndex);
                    if (message.nextPlayerId != null && Object.hasOwnProperty.call(message, "nextPlayerId"))
                        writer.uint32(34).string(message.nextPlayerId);
                    if (message.pagerExpiresAtMs != null && Object.hasOwnProperty.call(message, "pagerExpiresAtMs"))
                        writer.uint32(40).int64(message.pagerExpiresAtMs);
                    if (message.recommendedShardId != null && Object.hasOwnProperty.call(message, "recommendedShardId"))
                        writer.uint32(50).string(message.recommendedShardId);
                    return writer;
                };

                EvtQueueUpdate.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtQueueUpdate();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                if (!(message.queuedPlayerIds && message.queuedPlayerIds.length))
                                    message.queuedPlayerIds = [];
                                message.queuedPlayerIds.push(reader.string());
                                break;
                            }
                        case 3: {
                                message.availableSeatIndex = reader.int32();
                                break;
                            }
                        case 4: {
                                message.nextPlayerId = reader.string();
                                break;
                            }
                        case 5: {
                                message.pagerExpiresAtMs = reader.int64();
                                break;
                            }
                        case 6: {
                                message.recommendedShardId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtQueueUpdate.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.queuedPlayerIds != null && Object.hasOwnProperty.call(message, "queuedPlayerIds")) {
                        if (!Array.isArray(message.queuedPlayerIds))
                            return "queuedPlayerIds: array expected";
                        for (let i = 0; i < message.queuedPlayerIds.length; ++i)
                            if (!$util.isString(message.queuedPlayerIds[i]))
                                return "queuedPlayerIds: string[] expected";
                    }
                    if (message.availableSeatIndex != null && Object.hasOwnProperty.call(message, "availableSeatIndex"))
                        if (!$util.isInteger(message.availableSeatIndex))
                            return "availableSeatIndex: integer expected";
                    if (message.nextPlayerId != null && Object.hasOwnProperty.call(message, "nextPlayerId"))
                        if (!$util.isString(message.nextPlayerId))
                            return "nextPlayerId: string expected";
                    if (message.pagerExpiresAtMs != null && Object.hasOwnProperty.call(message, "pagerExpiresAtMs"))
                        if (!$util.isInteger(message.pagerExpiresAtMs) && !(message.pagerExpiresAtMs && $util.isInteger(message.pagerExpiresAtMs.low) && $util.isInteger(message.pagerExpiresAtMs.high)))
                            return "pagerExpiresAtMs: integer|Long expected";
                    if (message.recommendedShardId != null && Object.hasOwnProperty.call(message, "recommendedShardId"))
                        if (!$util.isString(message.recommendedShardId))
                            return "recommendedShardId: string expected";
                    return null;
                };

                EvtQueueUpdate.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtQueueUpdate)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtQueueUpdate: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtQueueUpdate();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.queuedPlayerIds) {
                        if (!Array.isArray(object.queuedPlayerIds))
                            throw TypeError(".velvet_noir.table.v1.EvtQueueUpdate.queuedPlayerIds: array expected");
                        message.queuedPlayerIds = [];
                        for (let i = 0; i < object.queuedPlayerIds.length; ++i)
                            message.queuedPlayerIds[i] = String(object.queuedPlayerIds[i]);
                    }
                    if (object.availableSeatIndex != null)
                        message.availableSeatIndex = object.availableSeatIndex | 0;
                    if (object.nextPlayerId != null)
                        message.nextPlayerId = String(object.nextPlayerId);
                    if (object.pagerExpiresAtMs != null)
                        if ($util.Long)
                            message.pagerExpiresAtMs = $util.Long.fromValue(object.pagerExpiresAtMs, false);
                        else if (typeof object.pagerExpiresAtMs === "string")
                            message.pagerExpiresAtMs = parseInt(object.pagerExpiresAtMs, 10);
                        else if (typeof object.pagerExpiresAtMs === "number")
                            message.pagerExpiresAtMs = object.pagerExpiresAtMs;
                        else if (typeof object.pagerExpiresAtMs === "object")
                            message.pagerExpiresAtMs = new $util.LongBits(object.pagerExpiresAtMs.low >>> 0, object.pagerExpiresAtMs.high >>> 0).toNumber();
                    if (object.recommendedShardId != null)
                        message.recommendedShardId = String(object.recommendedShardId);
                    return message;
                };

                EvtQueueUpdate.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.queuedPlayerIds = [];
                    if (options.defaults) {
                        object.tableId = "";
                        object.availableSeatIndex = 0;
                        object.nextPlayerId = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.pagerExpiresAtMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.pagerExpiresAtMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.recommendedShardId = "";
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.queuedPlayerIds && message.queuedPlayerIds.length) {
                        object.queuedPlayerIds = [];
                        for (let j = 0; j < message.queuedPlayerIds.length; ++j)
                            object.queuedPlayerIds[j] = message.queuedPlayerIds[j];
                    }
                    if (message.availableSeatIndex != null && Object.hasOwnProperty.call(message, "availableSeatIndex"))
                        object.availableSeatIndex = message.availableSeatIndex;
                    if (message.nextPlayerId != null && Object.hasOwnProperty.call(message, "nextPlayerId"))
                        object.nextPlayerId = message.nextPlayerId;
                    if (message.pagerExpiresAtMs != null && Object.hasOwnProperty.call(message, "pagerExpiresAtMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.pagerExpiresAtMs = typeof message.pagerExpiresAtMs === "number" ? BigInt(message.pagerExpiresAtMs) : $util.Long.fromBits(message.pagerExpiresAtMs.low >>> 0, message.pagerExpiresAtMs.high >>> 0, false).toBigInt();
                        else if (typeof message.pagerExpiresAtMs === "number")
                            object.pagerExpiresAtMs = options.longs === String ? String(message.pagerExpiresAtMs) : message.pagerExpiresAtMs;
                        else
                            object.pagerExpiresAtMs = options.longs === String ? $util.Long.prototype.toString.call(message.pagerExpiresAtMs) : options.longs === Number ? new $util.LongBits(message.pagerExpiresAtMs.low >>> 0, message.pagerExpiresAtMs.high >>> 0).toNumber() : message.pagerExpiresAtMs;
                    if (message.recommendedShardId != null && Object.hasOwnProperty.call(message, "recommendedShardId"))
                        object.recommendedShardId = message.recommendedShardId;
                    return object;
                };

                EvtQueueUpdate.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtQueueUpdate.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtQueueUpdate";
                };

                return EvtQueueUpdate;
            })();

            v1.FloorPlayerMeta = (function() {

                function FloorPlayerMeta(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                FloorPlayerMeta.prototype.playerId = "";
                FloorPlayerMeta.prototype.numericId = 0;
                FloorPlayerMeta.prototype.displayName = "";
                FloorPlayerMeta.prototype.avatarPreset = "";
                FloorPlayerMeta.prototype.isBot = false;
                FloorPlayerMeta.prototype.badge = "";

                FloorPlayerMeta.create = function create(properties) {
                    return new FloorPlayerMeta(properties);
                };

                FloorPlayerMeta.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(10).string(message.playerId);
                    if (message.numericId != null && Object.hasOwnProperty.call(message, "numericId"))
                        writer.uint32(16).uint32(message.numericId);
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        writer.uint32(26).string(message.displayName);
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        writer.uint32(34).string(message.avatarPreset);
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        writer.uint32(40).bool(message.isBot);
                    if (message.badge != null && Object.hasOwnProperty.call(message, "badge"))
                        writer.uint32(50).string(message.badge);
                    return writer;
                };

                FloorPlayerMeta.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.FloorPlayerMeta();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 2: {
                                message.numericId = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.displayName = reader.string();
                                break;
                            }
                        case 4: {
                                message.avatarPreset = reader.string();
                                break;
                            }
                        case 5: {
                                message.isBot = reader.bool();
                                break;
                            }
                        case 6: {
                                message.badge = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                FloorPlayerMeta.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.numericId != null && Object.hasOwnProperty.call(message, "numericId"))
                        if (!$util.isInteger(message.numericId))
                            return "numericId: integer expected";
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        if (!$util.isString(message.displayName))
                            return "displayName: string expected";
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        if (!$util.isString(message.avatarPreset))
                            return "avatarPreset: string expected";
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        if (typeof message.isBot !== "boolean")
                            return "isBot: boolean expected";
                    if (message.badge != null && Object.hasOwnProperty.call(message, "badge"))
                        if (!$util.isString(message.badge))
                            return "badge: string expected";
                    return null;
                };

                FloorPlayerMeta.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.FloorPlayerMeta)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.FloorPlayerMeta: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.FloorPlayerMeta();
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.numericId != null)
                        message.numericId = object.numericId >>> 0;
                    if (object.displayName != null)
                        message.displayName = String(object.displayName);
                    if (object.avatarPreset != null)
                        message.avatarPreset = String(object.avatarPreset);
                    if (object.isBot != null)
                        message.isBot = Boolean(object.isBot);
                    if (object.badge != null)
                        message.badge = String(object.badge);
                    return message;
                };

                FloorPlayerMeta.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.playerId = "";
                        object.numericId = 0;
                        object.displayName = "";
                        object.avatarPreset = "";
                        object.isBot = false;
                        object.badge = "";
                    }
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.numericId != null && Object.hasOwnProperty.call(message, "numericId"))
                        object.numericId = message.numericId;
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        object.displayName = message.displayName;
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        object.avatarPreset = message.avatarPreset;
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        object.isBot = message.isBot;
                    if (message.badge != null && Object.hasOwnProperty.call(message, "badge"))
                        object.badge = message.badge;
                    return object;
                };

                FloorPlayerMeta.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                FloorPlayerMeta.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.FloorPlayerMeta";
                };

                return FloorPlayerMeta;
            })();

            v1.FloorSeatOccupant = (function() {

                function FloorSeatOccupant(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                FloorSeatOccupant.prototype.seatIndex = 0;
                FloorSeatOccupant.prototype.playerId = "";
                FloorSeatOccupant.prototype.displayName = "";
                FloorSeatOccupant.prototype.avatarPreset = "";
                FloorSeatOccupant.prototype.isBot = false;
                FloorSeatOccupant.prototype.numericId = 0;

                FloorSeatOccupant.create = function create(properties) {
                    return new FloorSeatOccupant(properties);
                };

                FloorSeatOccupant.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        writer.uint32(8).uint32(message.seatIndex);
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(18).string(message.playerId);
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        writer.uint32(26).string(message.displayName);
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        writer.uint32(34).string(message.avatarPreset);
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        writer.uint32(40).bool(message.isBot);
                    if (message.numericId != null && Object.hasOwnProperty.call(message, "numericId"))
                        writer.uint32(48).uint32(message.numericId);
                    return writer;
                };

                FloorSeatOccupant.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.FloorSeatOccupant();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.seatIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 3: {
                                message.displayName = reader.string();
                                break;
                            }
                        case 4: {
                                message.avatarPreset = reader.string();
                                break;
                            }
                        case 5: {
                                message.isBot = reader.bool();
                                break;
                            }
                        case 6: {
                                message.numericId = reader.uint32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                FloorSeatOccupant.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        if (!$util.isInteger(message.seatIndex))
                            return "seatIndex: integer expected";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        if (!$util.isString(message.displayName))
                            return "displayName: string expected";
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        if (!$util.isString(message.avatarPreset))
                            return "avatarPreset: string expected";
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        if (typeof message.isBot !== "boolean")
                            return "isBot: boolean expected";
                    if (message.numericId != null && Object.hasOwnProperty.call(message, "numericId"))
                        if (!$util.isInteger(message.numericId))
                            return "numericId: integer expected";
                    return null;
                };

                FloorSeatOccupant.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.FloorSeatOccupant)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.FloorSeatOccupant: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.FloorSeatOccupant();
                    if (object.seatIndex != null)
                        message.seatIndex = object.seatIndex >>> 0;
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.displayName != null)
                        message.displayName = String(object.displayName);
                    if (object.avatarPreset != null)
                        message.avatarPreset = String(object.avatarPreset);
                    if (object.isBot != null)
                        message.isBot = Boolean(object.isBot);
                    if (object.numericId != null)
                        message.numericId = object.numericId >>> 0;
                    return message;
                };

                FloorSeatOccupant.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.seatIndex = 0;
                        object.playerId = "";
                        object.displayName = "";
                        object.avatarPreset = "";
                        object.isBot = false;
                        object.numericId = 0;
                    }
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        object.seatIndex = message.seatIndex;
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        object.displayName = message.displayName;
                    if (message.avatarPreset != null && Object.hasOwnProperty.call(message, "avatarPreset"))
                        object.avatarPreset = message.avatarPreset;
                    if (message.isBot != null && Object.hasOwnProperty.call(message, "isBot"))
                        object.isBot = message.isBot;
                    if (message.numericId != null && Object.hasOwnProperty.call(message, "numericId"))
                        object.numericId = message.numericId;
                    return object;
                };

                FloorSeatOccupant.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                FloorSeatOccupant.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.FloorSeatOccupant";
                };

                return FloorSeatOccupant;
            })();

            v1.FloorTableSummary = (function() {

                function FloorTableSummary(properties) {
                    this.occupants = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                FloorTableSummary.prototype.tableId = "";
                FloorTableSummary.prototype.gameType = 0;
                FloorTableSummary.prototype.state = 0;
                FloorTableSummary.prototype.street = 0;
                FloorTableSummary.prototype.pot = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                FloorTableSummary.prototype.occupiedSeats = 0;
                FloorTableSummary.prototype.maxSeats = 0;
                FloorTableSummary.prototype.dealerStatus = "";
                FloorTableSummary.prototype.occupants = $util.emptyArray;

                FloorTableSummary.create = function create(properties) {
                    return new FloorTableSummary(properties);
                };

                FloorTableSummary.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        writer.uint32(16).int32(message.gameType);
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        writer.uint32(24).int32(message.state);
                    if (message.street != null && Object.hasOwnProperty.call(message, "street"))
                        writer.uint32(32).int32(message.street);
                    if (message.pot != null && Object.hasOwnProperty.call(message, "pot"))
                        writer.uint32(40).int64(message.pot);
                    if (message.occupiedSeats != null && Object.hasOwnProperty.call(message, "occupiedSeats"))
                        writer.uint32(48).uint32(message.occupiedSeats);
                    if (message.maxSeats != null && Object.hasOwnProperty.call(message, "maxSeats"))
                        writer.uint32(56).uint32(message.maxSeats);
                    if (message.dealerStatus != null && Object.hasOwnProperty.call(message, "dealerStatus"))
                        writer.uint32(66).string(message.dealerStatus);
                    if (message.occupants != null && message.occupants.length)
                        for (let i = 0; i < message.occupants.length; ++i)
                            $root.velvet_noir.table.v1.FloorSeatOccupant.encode(message.occupants[i], writer.uint32(74).fork(), q + 1).ldelim();
                    return writer;
                };

                FloorTableSummary.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.FloorTableSummary();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.gameType = reader.int32();
                                break;
                            }
                        case 3: {
                                message.state = reader.int32();
                                break;
                            }
                        case 4: {
                                message.street = reader.int32();
                                break;
                            }
                        case 5: {
                                message.pot = reader.int64();
                                break;
                            }
                        case 6: {
                                message.occupiedSeats = reader.uint32();
                                break;
                            }
                        case 7: {
                                message.maxSeats = reader.uint32();
                                break;
                            }
                        case 8: {
                                message.dealerStatus = reader.string();
                                break;
                            }
                        case 9: {
                                if (!(message.occupants && message.occupants.length))
                                    message.occupants = [];
                                message.occupants.push($root.velvet_noir.table.v1.FloorSeatOccupant.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                FloorTableSummary.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        switch (message.gameType) {
                        default:
                            return "gameType: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        switch (message.state) {
                        default:
                            return "state: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                            break;
                        }
                    if (message.street != null && Object.hasOwnProperty.call(message, "street"))
                        switch (message.street) {
                        default:
                            return "street: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                            break;
                        }
                    if (message.pot != null && Object.hasOwnProperty.call(message, "pot"))
                        if (!$util.isInteger(message.pot) && !(message.pot && $util.isInteger(message.pot.low) && $util.isInteger(message.pot.high)))
                            return "pot: integer|Long expected";
                    if (message.occupiedSeats != null && Object.hasOwnProperty.call(message, "occupiedSeats"))
                        if (!$util.isInteger(message.occupiedSeats))
                            return "occupiedSeats: integer expected";
                    if (message.maxSeats != null && Object.hasOwnProperty.call(message, "maxSeats"))
                        if (!$util.isInteger(message.maxSeats))
                            return "maxSeats: integer expected";
                    if (message.dealerStatus != null && Object.hasOwnProperty.call(message, "dealerStatus"))
                        if (!$util.isString(message.dealerStatus))
                            return "dealerStatus: string expected";
                    if (message.occupants != null && Object.hasOwnProperty.call(message, "occupants")) {
                        if (!Array.isArray(message.occupants))
                            return "occupants: array expected";
                        for (let i = 0; i < message.occupants.length; ++i) {
                            let error = $root.velvet_noir.table.v1.FloorSeatOccupant.verify(message.occupants[i], long + 1);
                            if (error)
                                return "occupants." + error;
                        }
                    }
                    return null;
                };

                FloorTableSummary.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.FloorTableSummary)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.FloorTableSummary: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.FloorTableSummary();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    switch (object.gameType) {
                    default:
                        if (typeof object.gameType === "number") {
                            message.gameType = object.gameType;
                            break;
                        }
                        break;
                    case "GAME_TYPE_UNSPECIFIED":
                    case 0:
                        message.gameType = 0;
                        break;
                    case "TEEN_PATTI":
                    case 1:
                        message.gameType = 1;
                        break;
                    case "TEXAS_HOLDEM":
                    case 2:
                        message.gameType = 2;
                        break;
                    case "BLACKJACK":
                    case 3:
                        message.gameType = 3;
                        break;
                    case "ROULETTE":
                    case 4:
                        message.gameType = 4;
                        break;
                    case "SLOTS":
                    case 5:
                        message.gameType = 5;
                        break;
                    }
                    switch (object.state) {
                    default:
                        if (typeof object.state === "number") {
                            message.state = object.state;
                            break;
                        }
                        break;
                    case "STATE_UNSPECIFIED":
                    case 0:
                        message.state = 0;
                        break;
                    case "IDLE":
                    case 1:
                        message.state = 1;
                        break;
                    case "BOOT_COLLECTION":
                    case 2:
                        message.state = 2;
                        break;
                    case "DEAL_3_CARDS":
                    case 3:
                        message.state = 3;
                        break;
                    case "BETTING_LOOP":
                    case 4:
                        message.state = 4;
                        break;
                    case "SIDESHOW_PENDING":
                    case 5:
                        message.state = 5;
                        break;
                    case "SHOWDOWN":
                    case 6:
                        message.state = 6;
                        break;
                    case "POT_SETTLEMENT":
                    case 7:
                        message.state = 7;
                        break;
                    }
                    switch (object.street) {
                    default:
                        if (typeof object.street === "number") {
                            message.street = object.street;
                            break;
                        }
                        break;
                    case "STREET_UNSPECIFIED":
                    case 0:
                        message.street = 0;
                        break;
                    case "PREFLOP":
                    case 1:
                        message.street = 1;
                        break;
                    case "FLOP":
                    case 2:
                        message.street = 2;
                        break;
                    case "TURN":
                    case 3:
                        message.street = 3;
                        break;
                    case "RIVER":
                    case 4:
                        message.street = 4;
                        break;
                    }
                    if (object.pot != null)
                        if ($util.Long)
                            message.pot = $util.Long.fromValue(object.pot, false);
                        else if (typeof object.pot === "string")
                            message.pot = parseInt(object.pot, 10);
                        else if (typeof object.pot === "number")
                            message.pot = object.pot;
                        else if (typeof object.pot === "object")
                            message.pot = new $util.LongBits(object.pot.low >>> 0, object.pot.high >>> 0).toNumber();
                    if (object.occupiedSeats != null)
                        message.occupiedSeats = object.occupiedSeats >>> 0;
                    if (object.maxSeats != null)
                        message.maxSeats = object.maxSeats >>> 0;
                    if (object.dealerStatus != null)
                        message.dealerStatus = String(object.dealerStatus);
                    if (object.occupants) {
                        if (!Array.isArray(object.occupants))
                            throw TypeError(".velvet_noir.table.v1.FloorTableSummary.occupants: array expected");
                        message.occupants = [];
                        for (let i = 0; i < object.occupants.length; ++i) {
                            if (!$util.isObject(object.occupants[i]))
                                throw TypeError(".velvet_noir.table.v1.FloorTableSummary.occupants: object expected");
                            message.occupants[i] = $root.velvet_noir.table.v1.FloorSeatOccupant.fromObject(object.occupants[i], long + 1);
                        }
                    }
                    return message;
                };

                FloorTableSummary.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.occupants = [];
                    if (options.defaults) {
                        object.tableId = "";
                        object.gameType = options.enums === String ? "GAME_TYPE_UNSPECIFIED" : 0;
                        object.state = options.enums === String ? "STATE_UNSPECIFIED" : 0;
                        object.street = options.enums === String ? "STREET_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.pot = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.pot = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.occupiedSeats = 0;
                        object.maxSeats = 0;
                        object.dealerStatus = "";
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        object.gameType = options.enums === String ? $root.velvet_noir.table.v1.GameType[message.gameType] === undefined ? message.gameType : $root.velvet_noir.table.v1.GameType[message.gameType] : message.gameType;
                    if (message.state != null && Object.hasOwnProperty.call(message, "state"))
                        object.state = options.enums === String ? $root.velvet_noir.table.v1.TeenPattiState[message.state] === undefined ? message.state : $root.velvet_noir.table.v1.TeenPattiState[message.state] : message.state;
                    if (message.street != null && Object.hasOwnProperty.call(message, "street"))
                        object.street = options.enums === String ? $root.velvet_noir.table.v1.HoldemStreet[message.street] === undefined ? message.street : $root.velvet_noir.table.v1.HoldemStreet[message.street] : message.street;
                    if (message.pot != null && Object.hasOwnProperty.call(message, "pot"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.pot = typeof message.pot === "number" ? BigInt(message.pot) : $util.Long.fromBits(message.pot.low >>> 0, message.pot.high >>> 0, false).toBigInt();
                        else if (typeof message.pot === "number")
                            object.pot = options.longs === String ? String(message.pot) : message.pot;
                        else
                            object.pot = options.longs === String ? $util.Long.prototype.toString.call(message.pot) : options.longs === Number ? new $util.LongBits(message.pot.low >>> 0, message.pot.high >>> 0).toNumber() : message.pot;
                    if (message.occupiedSeats != null && Object.hasOwnProperty.call(message, "occupiedSeats"))
                        object.occupiedSeats = message.occupiedSeats;
                    if (message.maxSeats != null && Object.hasOwnProperty.call(message, "maxSeats"))
                        object.maxSeats = message.maxSeats;
                    if (message.dealerStatus != null && Object.hasOwnProperty.call(message, "dealerStatus"))
                        object.dealerStatus = message.dealerStatus;
                    if (message.occupants && message.occupants.length) {
                        object.occupants = [];
                        for (let j = 0; j < message.occupants.length; ++j)
                            object.occupants[j] = $root.velvet_noir.table.v1.FloorSeatOccupant.toObject(message.occupants[j], options, q + 1);
                    }
                    return object;
                };

                FloorTableSummary.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                FloorTableSummary.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.FloorTableSummary";
                };

                return FloorTableSummary;
            })();

            v1.EvtFloorState = (function() {

                function EvtFloorState(properties) {
                    this.players = [];
                    this.tables = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtFloorState.prototype.roomCode = "";
                EvtFloorState.prototype.assignedNumericId = 0;
                EvtFloorState.prototype.botsEnabled = false;
                EvtFloorState.prototype.players = $util.emptyArray;
                EvtFloorState.prototype.tables = $util.emptyArray;
                EvtFloorState.prototype.floor = 0;
                EvtFloorState.prototype.shardId = "";
                EvtFloorState.prototype.isPrivateLobby = false;
                EvtFloorState.prototype.freeWeeklyPassesRemaining = 0;
                EvtFloorState.prototype.hasVipHostPass = false;

                EvtFloorState.create = function create(properties) {
                    return new EvtFloorState(properties);
                };

                EvtFloorState.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        writer.uint32(10).string(message.roomCode);
                    if (message.assignedNumericId != null && Object.hasOwnProperty.call(message, "assignedNumericId"))
                        writer.uint32(16).uint32(message.assignedNumericId);
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        writer.uint32(24).bool(message.botsEnabled);
                    if (message.players != null && message.players.length)
                        for (let i = 0; i < message.players.length; ++i)
                            $root.velvet_noir.table.v1.FloorPlayerMeta.encode(message.players[i], writer.uint32(34).fork(), q + 1).ldelim();
                    if (message.tables != null && message.tables.length)
                        for (let i = 0; i < message.tables.length; ++i)
                            $root.velvet_noir.table.v1.FloorTableSummary.encode(message.tables[i], writer.uint32(42).fork(), q + 1).ldelim();
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        writer.uint32(48).int32(message.floor);
                    if (message.shardId != null && Object.hasOwnProperty.call(message, "shardId"))
                        writer.uint32(58).string(message.shardId);
                    if (message.isPrivateLobby != null && Object.hasOwnProperty.call(message, "isPrivateLobby"))
                        writer.uint32(64).bool(message.isPrivateLobby);
                    if (message.freeWeeklyPassesRemaining != null && Object.hasOwnProperty.call(message, "freeWeeklyPassesRemaining"))
                        writer.uint32(72).uint32(message.freeWeeklyPassesRemaining);
                    if (message.hasVipHostPass != null && Object.hasOwnProperty.call(message, "hasVipHostPass"))
                        writer.uint32(80).bool(message.hasVipHostPass);
                    return writer;
                };

                EvtFloorState.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtFloorState();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.roomCode = reader.string();
                                break;
                            }
                        case 2: {
                                message.assignedNumericId = reader.uint32();
                                break;
                            }
                        case 3: {
                                message.botsEnabled = reader.bool();
                                break;
                            }
                        case 4: {
                                if (!(message.players && message.players.length))
                                    message.players = [];
                                message.players.push($root.velvet_noir.table.v1.FloorPlayerMeta.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 5: {
                                if (!(message.tables && message.tables.length))
                                    message.tables = [];
                                message.tables.push($root.velvet_noir.table.v1.FloorTableSummary.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 6: {
                                message.floor = reader.int32();
                                break;
                            }
                        case 7: {
                                message.shardId = reader.string();
                                break;
                            }
                        case 8: {
                                message.isPrivateLobby = reader.bool();
                                break;
                            }
                        case 9: {
                                message.freeWeeklyPassesRemaining = reader.uint32();
                                break;
                            }
                        case 10: {
                                message.hasVipHostPass = reader.bool();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtFloorState.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        if (!$util.isString(message.roomCode))
                            return "roomCode: string expected";
                    if (message.assignedNumericId != null && Object.hasOwnProperty.call(message, "assignedNumericId"))
                        if (!$util.isInteger(message.assignedNumericId))
                            return "assignedNumericId: integer expected";
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        if (typeof message.botsEnabled !== "boolean")
                            return "botsEnabled: boolean expected";
                    if (message.players != null && Object.hasOwnProperty.call(message, "players")) {
                        if (!Array.isArray(message.players))
                            return "players: array expected";
                        for (let i = 0; i < message.players.length; ++i) {
                            let error = $root.velvet_noir.table.v1.FloorPlayerMeta.verify(message.players[i], long + 1);
                            if (error)
                                return "players." + error;
                        }
                    }
                    if (message.tables != null && Object.hasOwnProperty.call(message, "tables")) {
                        if (!Array.isArray(message.tables))
                            return "tables: array expected";
                        for (let i = 0; i < message.tables.length; ++i) {
                            let error = $root.velvet_noir.table.v1.FloorTableSummary.verify(message.tables[i], long + 1);
                            if (error)
                                return "tables." + error;
                        }
                    }
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        switch (message.floor) {
                        default:
                            return "floor: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    if (message.shardId != null && Object.hasOwnProperty.call(message, "shardId"))
                        if (!$util.isString(message.shardId))
                            return "shardId: string expected";
                    if (message.isPrivateLobby != null && Object.hasOwnProperty.call(message, "isPrivateLobby"))
                        if (typeof message.isPrivateLobby !== "boolean")
                            return "isPrivateLobby: boolean expected";
                    if (message.freeWeeklyPassesRemaining != null && Object.hasOwnProperty.call(message, "freeWeeklyPassesRemaining"))
                        if (!$util.isInteger(message.freeWeeklyPassesRemaining))
                            return "freeWeeklyPassesRemaining: integer expected";
                    if (message.hasVipHostPass != null && Object.hasOwnProperty.call(message, "hasVipHostPass"))
                        if (typeof message.hasVipHostPass !== "boolean")
                            return "hasVipHostPass: boolean expected";
                    return null;
                };

                EvtFloorState.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtFloorState)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtFloorState: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtFloorState();
                    if (object.roomCode != null)
                        message.roomCode = String(object.roomCode);
                    if (object.assignedNumericId != null)
                        message.assignedNumericId = object.assignedNumericId >>> 0;
                    if (object.botsEnabled != null)
                        message.botsEnabled = Boolean(object.botsEnabled);
                    if (object.players) {
                        if (!Array.isArray(object.players))
                            throw TypeError(".velvet_noir.table.v1.EvtFloorState.players: array expected");
                        message.players = [];
                        for (let i = 0; i < object.players.length; ++i) {
                            if (!$util.isObject(object.players[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtFloorState.players: object expected");
                            message.players[i] = $root.velvet_noir.table.v1.FloorPlayerMeta.fromObject(object.players[i], long + 1);
                        }
                    }
                    if (object.tables) {
                        if (!Array.isArray(object.tables))
                            throw TypeError(".velvet_noir.table.v1.EvtFloorState.tables: array expected");
                        message.tables = [];
                        for (let i = 0; i < object.tables.length; ++i) {
                            if (!$util.isObject(object.tables[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtFloorState.tables: object expected");
                            message.tables[i] = $root.velvet_noir.table.v1.FloorTableSummary.fromObject(object.tables[i], long + 1);
                        }
                    }
                    switch (object.floor) {
                    default:
                        if (typeof object.floor === "number") {
                            message.floor = object.floor;
                            break;
                        }
                        break;
                    case "FLOOR_UNSPECIFIED":
                    case 0:
                        message.floor = 0;
                        break;
                    case "VELVET_PARLOR":
                    case 1:
                        message.floor = 1;
                        break;
                    case "NEON_PIT":
                    case 2:
                        message.floor = 2;
                        break;
                    case "CRIMSON_PENTHOUSE":
                    case 3:
                        message.floor = 3;
                        break;
                    }
                    if (object.shardId != null)
                        message.shardId = String(object.shardId);
                    if (object.isPrivateLobby != null)
                        message.isPrivateLobby = Boolean(object.isPrivateLobby);
                    if (object.freeWeeklyPassesRemaining != null)
                        message.freeWeeklyPassesRemaining = object.freeWeeklyPassesRemaining >>> 0;
                    if (object.hasVipHostPass != null)
                        message.hasVipHostPass = Boolean(object.hasVipHostPass);
                    return message;
                };

                EvtFloorState.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.players = [];
                        object.tables = [];
                    }
                    if (options.defaults) {
                        object.roomCode = "";
                        object.assignedNumericId = 0;
                        object.botsEnabled = false;
                        object.floor = options.enums === String ? "FLOOR_UNSPECIFIED" : 0;
                        object.shardId = "";
                        object.isPrivateLobby = false;
                        object.freeWeeklyPassesRemaining = 0;
                        object.hasVipHostPass = false;
                    }
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        object.roomCode = message.roomCode;
                    if (message.assignedNumericId != null && Object.hasOwnProperty.call(message, "assignedNumericId"))
                        object.assignedNumericId = message.assignedNumericId;
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        object.botsEnabled = message.botsEnabled;
                    if (message.players && message.players.length) {
                        object.players = [];
                        for (let j = 0; j < message.players.length; ++j)
                            object.players[j] = $root.velvet_noir.table.v1.FloorPlayerMeta.toObject(message.players[j], options, q + 1);
                    }
                    if (message.tables && message.tables.length) {
                        object.tables = [];
                        for (let j = 0; j < message.tables.length; ++j)
                            object.tables[j] = $root.velvet_noir.table.v1.FloorTableSummary.toObject(message.tables[j], options, q + 1);
                    }
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        object.floor = options.enums === String ? $root.velvet_noir.table.v1.CasinoFloor[message.floor] === undefined ? message.floor : $root.velvet_noir.table.v1.CasinoFloor[message.floor] : message.floor;
                    if (message.shardId != null && Object.hasOwnProperty.call(message, "shardId"))
                        object.shardId = message.shardId;
                    if (message.isPrivateLobby != null && Object.hasOwnProperty.call(message, "isPrivateLobby"))
                        object.isPrivateLobby = message.isPrivateLobby;
                    if (message.freeWeeklyPassesRemaining != null && Object.hasOwnProperty.call(message, "freeWeeklyPassesRemaining"))
                        object.freeWeeklyPassesRemaining = message.freeWeeklyPassesRemaining;
                    if (message.hasVipHostPass != null && Object.hasOwnProperty.call(message, "hasVipHostPass"))
                        object.hasVipHostPass = message.hasVipHostPass;
                    return object;
                };

                EvtFloorState.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtFloorState.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtFloorState";
                };

                return EvtFloorState;
            })();

            v1.EvtPrivateLobbyState = (function() {

                function EvtPrivateLobbyState(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtPrivateLobbyState.prototype.roomCode = "";
                EvtPrivateLobbyState.prototype.hostPlayerId = "";
                EvtPrivateLobbyState.prototype.lobbyName = "";
                EvtPrivateLobbyState.prototype.defaultTeenPattiVariant = 0;
                EvtPrivateLobbyState.prototype.startingStack = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtPrivateLobbyState.prototype.turnTimerSeconds = 0;
                EvtPrivateLobbyState.prototype.botsEnabled = false;
                EvtPrivateLobbyState.prototype.isVipUnlimited = false;
                EvtPrivateLobbyState.prototype.expiresAtMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtPrivateLobbyState.prototype.freeWeeklyPassesRemaining = 0;

                EvtPrivateLobbyState.create = function create(properties) {
                    return new EvtPrivateLobbyState(properties);
                };

                EvtPrivateLobbyState.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        writer.uint32(10).string(message.roomCode);
                    if (message.hostPlayerId != null && Object.hasOwnProperty.call(message, "hostPlayerId"))
                        writer.uint32(18).string(message.hostPlayerId);
                    if (message.lobbyName != null && Object.hasOwnProperty.call(message, "lobbyName"))
                        writer.uint32(26).string(message.lobbyName);
                    if (message.defaultTeenPattiVariant != null && Object.hasOwnProperty.call(message, "defaultTeenPattiVariant"))
                        writer.uint32(32).int32(message.defaultTeenPattiVariant);
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        writer.uint32(40).int64(message.startingStack);
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        writer.uint32(48).uint32(message.turnTimerSeconds);
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        writer.uint32(56).bool(message.botsEnabled);
                    if (message.isVipUnlimited != null && Object.hasOwnProperty.call(message, "isVipUnlimited"))
                        writer.uint32(64).bool(message.isVipUnlimited);
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        writer.uint32(72).int64(message.expiresAtMs);
                    if (message.freeWeeklyPassesRemaining != null && Object.hasOwnProperty.call(message, "freeWeeklyPassesRemaining"))
                        writer.uint32(80).uint32(message.freeWeeklyPassesRemaining);
                    return writer;
                };

                EvtPrivateLobbyState.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtPrivateLobbyState();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.roomCode = reader.string();
                                break;
                            }
                        case 2: {
                                message.hostPlayerId = reader.string();
                                break;
                            }
                        case 3: {
                                message.lobbyName = reader.string();
                                break;
                            }
                        case 4: {
                                message.defaultTeenPattiVariant = reader.int32();
                                break;
                            }
                        case 5: {
                                message.startingStack = reader.int64();
                                break;
                            }
                        case 6: {
                                message.turnTimerSeconds = reader.uint32();
                                break;
                            }
                        case 7: {
                                message.botsEnabled = reader.bool();
                                break;
                            }
                        case 8: {
                                message.isVipUnlimited = reader.bool();
                                break;
                            }
                        case 9: {
                                message.expiresAtMs = reader.int64();
                                break;
                            }
                        case 10: {
                                message.freeWeeklyPassesRemaining = reader.uint32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtPrivateLobbyState.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        if (!$util.isString(message.roomCode))
                            return "roomCode: string expected";
                    if (message.hostPlayerId != null && Object.hasOwnProperty.call(message, "hostPlayerId"))
                        if (!$util.isString(message.hostPlayerId))
                            return "hostPlayerId: string expected";
                    if (message.lobbyName != null && Object.hasOwnProperty.call(message, "lobbyName"))
                        if (!$util.isString(message.lobbyName))
                            return "lobbyName: string expected";
                    if (message.defaultTeenPattiVariant != null && Object.hasOwnProperty.call(message, "defaultTeenPattiVariant"))
                        switch (message.defaultTeenPattiVariant) {
                        default:
                            return "defaultTeenPattiVariant: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        if (!$util.isInteger(message.startingStack) && !(message.startingStack && $util.isInteger(message.startingStack.low) && $util.isInteger(message.startingStack.high)))
                            return "startingStack: integer|Long expected";
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        if (!$util.isInteger(message.turnTimerSeconds))
                            return "turnTimerSeconds: integer expected";
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        if (typeof message.botsEnabled !== "boolean")
                            return "botsEnabled: boolean expected";
                    if (message.isVipUnlimited != null && Object.hasOwnProperty.call(message, "isVipUnlimited"))
                        if (typeof message.isVipUnlimited !== "boolean")
                            return "isVipUnlimited: boolean expected";
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        if (!$util.isInteger(message.expiresAtMs) && !(message.expiresAtMs && $util.isInteger(message.expiresAtMs.low) && $util.isInteger(message.expiresAtMs.high)))
                            return "expiresAtMs: integer|Long expected";
                    if (message.freeWeeklyPassesRemaining != null && Object.hasOwnProperty.call(message, "freeWeeklyPassesRemaining"))
                        if (!$util.isInteger(message.freeWeeklyPassesRemaining))
                            return "freeWeeklyPassesRemaining: integer expected";
                    return null;
                };

                EvtPrivateLobbyState.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtPrivateLobbyState)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtPrivateLobbyState: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtPrivateLobbyState();
                    if (object.roomCode != null)
                        message.roomCode = String(object.roomCode);
                    if (object.hostPlayerId != null)
                        message.hostPlayerId = String(object.hostPlayerId);
                    if (object.lobbyName != null)
                        message.lobbyName = String(object.lobbyName);
                    switch (object.defaultTeenPattiVariant) {
                    default:
                        if (typeof object.defaultTeenPattiVariant === "number") {
                            message.defaultTeenPattiVariant = object.defaultTeenPattiVariant;
                            break;
                        }
                        break;
                    case "TEEN_PATTI_VARIANT_UNSPECIFIED":
                    case 0:
                        message.defaultTeenPattiVariant = 0;
                        break;
                    case "CLASSIC":
                    case 1:
                        message.defaultTeenPattiVariant = 1;
                        break;
                    case "MUFLIS":
                    case 2:
                        message.defaultTeenPattiVariant = 2;
                        break;
                    case "AK47":
                    case 3:
                        message.defaultTeenPattiVariant = 3;
                        break;
                    case "NINE_NINE_NINE":
                    case 4:
                        message.defaultTeenPattiVariant = 4;
                        break;
                    case "HUKAM":
                    case 5:
                        message.defaultTeenPattiVariant = 5;
                        break;
                    }
                    if (object.startingStack != null)
                        if ($util.Long)
                            message.startingStack = $util.Long.fromValue(object.startingStack, false);
                        else if (typeof object.startingStack === "string")
                            message.startingStack = parseInt(object.startingStack, 10);
                        else if (typeof object.startingStack === "number")
                            message.startingStack = object.startingStack;
                        else if (typeof object.startingStack === "object")
                            message.startingStack = new $util.LongBits(object.startingStack.low >>> 0, object.startingStack.high >>> 0).toNumber();
                    if (object.turnTimerSeconds != null)
                        message.turnTimerSeconds = object.turnTimerSeconds >>> 0;
                    if (object.botsEnabled != null)
                        message.botsEnabled = Boolean(object.botsEnabled);
                    if (object.isVipUnlimited != null)
                        message.isVipUnlimited = Boolean(object.isVipUnlimited);
                    if (object.expiresAtMs != null)
                        if ($util.Long)
                            message.expiresAtMs = $util.Long.fromValue(object.expiresAtMs, false);
                        else if (typeof object.expiresAtMs === "string")
                            message.expiresAtMs = parseInt(object.expiresAtMs, 10);
                        else if (typeof object.expiresAtMs === "number")
                            message.expiresAtMs = object.expiresAtMs;
                        else if (typeof object.expiresAtMs === "object")
                            message.expiresAtMs = new $util.LongBits(object.expiresAtMs.low >>> 0, object.expiresAtMs.high >>> 0).toNumber();
                    if (object.freeWeeklyPassesRemaining != null)
                        message.freeWeeklyPassesRemaining = object.freeWeeklyPassesRemaining >>> 0;
                    return message;
                };

                EvtPrivateLobbyState.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.roomCode = "";
                        object.hostPlayerId = "";
                        object.lobbyName = "";
                        object.defaultTeenPattiVariant = options.enums === String ? "TEEN_PATTI_VARIANT_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.startingStack = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.startingStack = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.turnTimerSeconds = 0;
                        object.botsEnabled = false;
                        object.isVipUnlimited = false;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.expiresAtMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.expiresAtMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.freeWeeklyPassesRemaining = 0;
                    }
                    if (message.roomCode != null && Object.hasOwnProperty.call(message, "roomCode"))
                        object.roomCode = message.roomCode;
                    if (message.hostPlayerId != null && Object.hasOwnProperty.call(message, "hostPlayerId"))
                        object.hostPlayerId = message.hostPlayerId;
                    if (message.lobbyName != null && Object.hasOwnProperty.call(message, "lobbyName"))
                        object.lobbyName = message.lobbyName;
                    if (message.defaultTeenPattiVariant != null && Object.hasOwnProperty.call(message, "defaultTeenPattiVariant"))
                        object.defaultTeenPattiVariant = options.enums === String ? $root.velvet_noir.table.v1.TeenPattiVariant[message.defaultTeenPattiVariant] === undefined ? message.defaultTeenPattiVariant : $root.velvet_noir.table.v1.TeenPattiVariant[message.defaultTeenPattiVariant] : message.defaultTeenPattiVariant;
                    if (message.startingStack != null && Object.hasOwnProperty.call(message, "startingStack"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.startingStack = typeof message.startingStack === "number" ? BigInt(message.startingStack) : $util.Long.fromBits(message.startingStack.low >>> 0, message.startingStack.high >>> 0, false).toBigInt();
                        else if (typeof message.startingStack === "number")
                            object.startingStack = options.longs === String ? String(message.startingStack) : message.startingStack;
                        else
                            object.startingStack = options.longs === String ? $util.Long.prototype.toString.call(message.startingStack) : options.longs === Number ? new $util.LongBits(message.startingStack.low >>> 0, message.startingStack.high >>> 0).toNumber() : message.startingStack;
                    if (message.turnTimerSeconds != null && Object.hasOwnProperty.call(message, "turnTimerSeconds"))
                        object.turnTimerSeconds = message.turnTimerSeconds;
                    if (message.botsEnabled != null && Object.hasOwnProperty.call(message, "botsEnabled"))
                        object.botsEnabled = message.botsEnabled;
                    if (message.isVipUnlimited != null && Object.hasOwnProperty.call(message, "isVipUnlimited"))
                        object.isVipUnlimited = message.isVipUnlimited;
                    if (message.expiresAtMs != null && Object.hasOwnProperty.call(message, "expiresAtMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.expiresAtMs = typeof message.expiresAtMs === "number" ? BigInt(message.expiresAtMs) : $util.Long.fromBits(message.expiresAtMs.low >>> 0, message.expiresAtMs.high >>> 0, false).toBigInt();
                        else if (typeof message.expiresAtMs === "number")
                            object.expiresAtMs = options.longs === String ? String(message.expiresAtMs) : message.expiresAtMs;
                        else
                            object.expiresAtMs = options.longs === String ? $util.Long.prototype.toString.call(message.expiresAtMs) : options.longs === Number ? new $util.LongBits(message.expiresAtMs.low >>> 0, message.expiresAtMs.high >>> 0).toNumber() : message.expiresAtMs;
                    if (message.freeWeeklyPassesRemaining != null && Object.hasOwnProperty.call(message, "freeWeeklyPassesRemaining"))
                        object.freeWeeklyPassesRemaining = message.freeWeeklyPassesRemaining;
                    return object;
                };

                EvtPrivateLobbyState.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtPrivateLobbyState.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtPrivateLobbyState";
                };

                return EvtPrivateLobbyState;
            })();

            v1.EvtSpectatorReaction = (function() {

                function EvtSpectatorReaction(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtSpectatorReaction.prototype.tableId = "";
                EvtSpectatorReaction.prototype.playerId = "";
                EvtSpectatorReaction.prototype.displayName = "";
                EvtSpectatorReaction.prototype.reactionCode = "";

                EvtSpectatorReaction.create = function create(properties) {
                    return new EvtSpectatorReaction(properties);
                };

                EvtSpectatorReaction.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(18).string(message.playerId);
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        writer.uint32(26).string(message.displayName);
                    if (message.reactionCode != null && Object.hasOwnProperty.call(message, "reactionCode"))
                        writer.uint32(34).string(message.reactionCode);
                    return writer;
                };

                EvtSpectatorReaction.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtSpectatorReaction();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 3: {
                                message.displayName = reader.string();
                                break;
                            }
                        case 4: {
                                message.reactionCode = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtSpectatorReaction.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        if (!$util.isString(message.displayName))
                            return "displayName: string expected";
                    if (message.reactionCode != null && Object.hasOwnProperty.call(message, "reactionCode"))
                        if (!$util.isString(message.reactionCode))
                            return "reactionCode: string expected";
                    return null;
                };

                EvtSpectatorReaction.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtSpectatorReaction)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtSpectatorReaction: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtSpectatorReaction();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.displayName != null)
                        message.displayName = String(object.displayName);
                    if (object.reactionCode != null)
                        message.reactionCode = String(object.reactionCode);
                    return message;
                };

                EvtSpectatorReaction.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.tableId = "";
                        object.playerId = "";
                        object.displayName = "";
                        object.reactionCode = "";
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        object.displayName = message.displayName;
                    if (message.reactionCode != null && Object.hasOwnProperty.call(message, "reactionCode"))
                        object.reactionCode = message.reactionCode;
                    return object;
                };

                EvtSpectatorReaction.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtSpectatorReaction.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtSpectatorReaction";
                };

                return EvtSpectatorReaction;
            })();

            v1.EvtShardHopReady = (function() {

                function EvtShardHopReady(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtShardHopReady.prototype.targetShardId = "";
                EvtShardHopReady.prototype.targetTableId = "";
                EvtShardHopReady.prototype.gameType = 0;
                EvtShardHopReady.prototype.floor = 0;

                EvtShardHopReady.create = function create(properties) {
                    return new EvtShardHopReady(properties);
                };

                EvtShardHopReady.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.targetShardId != null && Object.hasOwnProperty.call(message, "targetShardId"))
                        writer.uint32(10).string(message.targetShardId);
                    if (message.targetTableId != null && Object.hasOwnProperty.call(message, "targetTableId"))
                        writer.uint32(18).string(message.targetTableId);
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        writer.uint32(24).int32(message.gameType);
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        writer.uint32(32).int32(message.floor);
                    return writer;
                };

                EvtShardHopReady.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtShardHopReady();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.targetShardId = reader.string();
                                break;
                            }
                        case 2: {
                                message.targetTableId = reader.string();
                                break;
                            }
                        case 3: {
                                message.gameType = reader.int32();
                                break;
                            }
                        case 4: {
                                message.floor = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtShardHopReady.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.targetShardId != null && Object.hasOwnProperty.call(message, "targetShardId"))
                        if (!$util.isString(message.targetShardId))
                            return "targetShardId: string expected";
                    if (message.targetTableId != null && Object.hasOwnProperty.call(message, "targetTableId"))
                        if (!$util.isString(message.targetTableId))
                            return "targetTableId: string expected";
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        switch (message.gameType) {
                        default:
                            return "gameType: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        switch (message.floor) {
                        default:
                            return "floor: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    return null;
                };

                EvtShardHopReady.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtShardHopReady)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtShardHopReady: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtShardHopReady();
                    if (object.targetShardId != null)
                        message.targetShardId = String(object.targetShardId);
                    if (object.targetTableId != null)
                        message.targetTableId = String(object.targetTableId);
                    switch (object.gameType) {
                    default:
                        if (typeof object.gameType === "number") {
                            message.gameType = object.gameType;
                            break;
                        }
                        break;
                    case "GAME_TYPE_UNSPECIFIED":
                    case 0:
                        message.gameType = 0;
                        break;
                    case "TEEN_PATTI":
                    case 1:
                        message.gameType = 1;
                        break;
                    case "TEXAS_HOLDEM":
                    case 2:
                        message.gameType = 2;
                        break;
                    case "BLACKJACK":
                    case 3:
                        message.gameType = 3;
                        break;
                    case "ROULETTE":
                    case 4:
                        message.gameType = 4;
                        break;
                    case "SLOTS":
                    case 5:
                        message.gameType = 5;
                        break;
                    }
                    switch (object.floor) {
                    default:
                        if (typeof object.floor === "number") {
                            message.floor = object.floor;
                            break;
                        }
                        break;
                    case "FLOOR_UNSPECIFIED":
                    case 0:
                        message.floor = 0;
                        break;
                    case "VELVET_PARLOR":
                    case 1:
                        message.floor = 1;
                        break;
                    case "NEON_PIT":
                    case 2:
                        message.floor = 2;
                        break;
                    case "CRIMSON_PENTHOUSE":
                    case 3:
                        message.floor = 3;
                        break;
                    }
                    return message;
                };

                EvtShardHopReady.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.targetShardId = "";
                        object.targetTableId = "";
                        object.gameType = options.enums === String ? "GAME_TYPE_UNSPECIFIED" : 0;
                        object.floor = options.enums === String ? "FLOOR_UNSPECIFIED" : 0;
                    }
                    if (message.targetShardId != null && Object.hasOwnProperty.call(message, "targetShardId"))
                        object.targetShardId = message.targetShardId;
                    if (message.targetTableId != null && Object.hasOwnProperty.call(message, "targetTableId"))
                        object.targetTableId = message.targetTableId;
                    if (message.gameType != null && Object.hasOwnProperty.call(message, "gameType"))
                        object.gameType = options.enums === String ? $root.velvet_noir.table.v1.GameType[message.gameType] === undefined ? message.gameType : $root.velvet_noir.table.v1.GameType[message.gameType] : message.gameType;
                    if (message.floor != null && Object.hasOwnProperty.call(message, "floor"))
                        object.floor = options.enums === String ? $root.velvet_noir.table.v1.CasinoFloor[message.floor] === undefined ? message.floor : $root.velvet_noir.table.v1.CasinoFloor[message.floor] : message.floor;
                    return object;
                };

                EvtShardHopReady.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtShardHopReady.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtShardHopReady";
                };

                return EvtShardHopReady;
            })();

            v1.EquippedCosmetic = (function() {

                function EquippedCosmetic(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EquippedCosmetic.prototype.slot = 0;
                EquippedCosmetic.prototype.itemId = "";

                EquippedCosmetic.create = function create(properties) {
                    return new EquippedCosmetic(properties);
                };

                EquippedCosmetic.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.slot != null && Object.hasOwnProperty.call(message, "slot"))
                        writer.uint32(8).int32(message.slot);
                    if (message.itemId != null && Object.hasOwnProperty.call(message, "itemId"))
                        writer.uint32(18).string(message.itemId);
                    return writer;
                };

                EquippedCosmetic.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EquippedCosmetic();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.slot = reader.int32();
                                break;
                            }
                        case 2: {
                                message.itemId = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EquippedCosmetic.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.slot != null && Object.hasOwnProperty.call(message, "slot"))
                        switch (message.slot) {
                        default:
                            return "slot: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                            break;
                        }
                    if (message.itemId != null && Object.hasOwnProperty.call(message, "itemId"))
                        if (!$util.isString(message.itemId))
                            return "itemId: string expected";
                    return null;
                };

                EquippedCosmetic.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EquippedCosmetic)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EquippedCosmetic: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EquippedCosmetic();
                    switch (object.slot) {
                    default:
                        if (typeof object.slot === "number") {
                            message.slot = object.slot;
                            break;
                        }
                        break;
                    case "COSMETIC_SLOT_UNSPECIFIED":
                    case 0:
                        message.slot = 0;
                        break;
                    case "SUIT_JACKET":
                    case 1:
                        message.slot = 1;
                        break;
                    case "WRISTWEAR":
                    case 2:
                        message.slot = 2;
                        break;
                    case "JEWELRY_RING":
                    case 3:
                        message.slot = 3;
                        break;
                    case "TABLE_PROP":
                    case 4:
                        message.slot = 4;
                        break;
                    case "CARD_BACK":
                    case 5:
                        message.slot = 5;
                        break;
                    }
                    if (object.itemId != null)
                        message.itemId = String(object.itemId);
                    return message;
                };

                EquippedCosmetic.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.slot = options.enums === String ? "COSMETIC_SLOT_UNSPECIFIED" : 0;
                        object.itemId = "";
                    }
                    if (message.slot != null && Object.hasOwnProperty.call(message, "slot"))
                        object.slot = options.enums === String ? $root.velvet_noir.table.v1.CosmeticSlot[message.slot] === undefined ? message.slot : $root.velvet_noir.table.v1.CosmeticSlot[message.slot] : message.slot;
                    if (message.itemId != null && Object.hasOwnProperty.call(message, "itemId"))
                        object.itemId = message.itemId;
                    return object;
                };

                EquippedCosmetic.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EquippedCosmetic.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EquippedCosmetic";
                };

                return EquippedCosmetic;
            })();

            v1.EvtWardrobeState = (function() {

                function EvtWardrobeState(properties) {
                    this.equipped = [];
                    this.unlockedItemIds = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtWardrobeState.prototype.playerId = "";
                EvtWardrobeState.prototype.equipped = $util.emptyArray;
                EvtWardrobeState.prototype.unlockedItemIds = $util.emptyArray;

                EvtWardrobeState.create = function create(properties) {
                    return new EvtWardrobeState(properties);
                };

                EvtWardrobeState.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(10).string(message.playerId);
                    if (message.equipped != null && message.equipped.length)
                        for (let i = 0; i < message.equipped.length; ++i)
                            $root.velvet_noir.table.v1.EquippedCosmetic.encode(message.equipped[i], writer.uint32(18).fork(), q + 1).ldelim();
                    if (message.unlockedItemIds != null && message.unlockedItemIds.length)
                        for (let i = 0; i < message.unlockedItemIds.length; ++i)
                            writer.uint32(26).string(message.unlockedItemIds[i]);
                    return writer;
                };

                EvtWardrobeState.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtWardrobeState();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 2: {
                                if (!(message.equipped && message.equipped.length))
                                    message.equipped = [];
                                message.equipped.push($root.velvet_noir.table.v1.EquippedCosmetic.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 3: {
                                if (!(message.unlockedItemIds && message.unlockedItemIds.length))
                                    message.unlockedItemIds = [];
                                message.unlockedItemIds.push(reader.string());
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtWardrobeState.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.equipped != null && Object.hasOwnProperty.call(message, "equipped")) {
                        if (!Array.isArray(message.equipped))
                            return "equipped: array expected";
                        for (let i = 0; i < message.equipped.length; ++i) {
                            let error = $root.velvet_noir.table.v1.EquippedCosmetic.verify(message.equipped[i], long + 1);
                            if (error)
                                return "equipped." + error;
                        }
                    }
                    if (message.unlockedItemIds != null && Object.hasOwnProperty.call(message, "unlockedItemIds")) {
                        if (!Array.isArray(message.unlockedItemIds))
                            return "unlockedItemIds: array expected";
                        for (let i = 0; i < message.unlockedItemIds.length; ++i)
                            if (!$util.isString(message.unlockedItemIds[i]))
                                return "unlockedItemIds: string[] expected";
                    }
                    return null;
                };

                EvtWardrobeState.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtWardrobeState)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtWardrobeState: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtWardrobeState();
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.equipped) {
                        if (!Array.isArray(object.equipped))
                            throw TypeError(".velvet_noir.table.v1.EvtWardrobeState.equipped: array expected");
                        message.equipped = [];
                        for (let i = 0; i < object.equipped.length; ++i) {
                            if (!$util.isObject(object.equipped[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtWardrobeState.equipped: object expected");
                            message.equipped[i] = $root.velvet_noir.table.v1.EquippedCosmetic.fromObject(object.equipped[i], long + 1);
                        }
                    }
                    if (object.unlockedItemIds) {
                        if (!Array.isArray(object.unlockedItemIds))
                            throw TypeError(".velvet_noir.table.v1.EvtWardrobeState.unlockedItemIds: array expected");
                        message.unlockedItemIds = [];
                        for (let i = 0; i < object.unlockedItemIds.length; ++i)
                            message.unlockedItemIds[i] = String(object.unlockedItemIds[i]);
                    }
                    return message;
                };

                EvtWardrobeState.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.equipped = [];
                        object.unlockedItemIds = [];
                    }
                    if (options.defaults)
                        object.playerId = "";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.equipped && message.equipped.length) {
                        object.equipped = [];
                        for (let j = 0; j < message.equipped.length; ++j)
                            object.equipped[j] = $root.velvet_noir.table.v1.EquippedCosmetic.toObject(message.equipped[j], options, q + 1);
                    }
                    if (message.unlockedItemIds && message.unlockedItemIds.length) {
                        object.unlockedItemIds = [];
                        for (let j = 0; j < message.unlockedItemIds.length; ++j)
                            object.unlockedItemIds[j] = message.unlockedItemIds[j];
                    }
                    return object;
                };

                EvtWardrobeState.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtWardrobeState.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtWardrobeState";
                };

                return EvtWardrobeState;
            })();

            v1.MissionProgress = (function() {

                function MissionProgress(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                MissionProgress.prototype.missionId = "";
                MissionProgress.prototype.title = "";
                MissionProgress.prototype.description = "";
                MissionProgress.prototype.progress = 0;
                MissionProgress.prototype.target = 0;
                MissionProgress.prototype.rewardChips = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                MissionProgress.prototype.rewardPrestigeXp = 0;
                MissionProgress.prototype.status = 0;

                MissionProgress.create = function create(properties) {
                    return new MissionProgress(properties);
                };

                MissionProgress.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.missionId != null && Object.hasOwnProperty.call(message, "missionId"))
                        writer.uint32(10).string(message.missionId);
                    if (message.title != null && Object.hasOwnProperty.call(message, "title"))
                        writer.uint32(18).string(message.title);
                    if (message.description != null && Object.hasOwnProperty.call(message, "description"))
                        writer.uint32(26).string(message.description);
                    if (message.progress != null && Object.hasOwnProperty.call(message, "progress"))
                        writer.uint32(32).uint32(message.progress);
                    if (message.target != null && Object.hasOwnProperty.call(message, "target"))
                        writer.uint32(40).uint32(message.target);
                    if (message.rewardChips != null && Object.hasOwnProperty.call(message, "rewardChips"))
                        writer.uint32(48).int64(message.rewardChips);
                    if (message.rewardPrestigeXp != null && Object.hasOwnProperty.call(message, "rewardPrestigeXp"))
                        writer.uint32(56).uint32(message.rewardPrestigeXp);
                    if (message.status != null && Object.hasOwnProperty.call(message, "status"))
                        writer.uint32(64).int32(message.status);
                    return writer;
                };

                MissionProgress.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.MissionProgress();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.missionId = reader.string();
                                break;
                            }
                        case 2: {
                                message.title = reader.string();
                                break;
                            }
                        case 3: {
                                message.description = reader.string();
                                break;
                            }
                        case 4: {
                                message.progress = reader.uint32();
                                break;
                            }
                        case 5: {
                                message.target = reader.uint32();
                                break;
                            }
                        case 6: {
                                message.rewardChips = reader.int64();
                                break;
                            }
                        case 7: {
                                message.rewardPrestigeXp = reader.uint32();
                                break;
                            }
                        case 8: {
                                message.status = reader.int32();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                MissionProgress.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.missionId != null && Object.hasOwnProperty.call(message, "missionId"))
                        if (!$util.isString(message.missionId))
                            return "missionId: string expected";
                    if (message.title != null && Object.hasOwnProperty.call(message, "title"))
                        if (!$util.isString(message.title))
                            return "title: string expected";
                    if (message.description != null && Object.hasOwnProperty.call(message, "description"))
                        if (!$util.isString(message.description))
                            return "description: string expected";
                    if (message.progress != null && Object.hasOwnProperty.call(message, "progress"))
                        if (!$util.isInteger(message.progress))
                            return "progress: integer expected";
                    if (message.target != null && Object.hasOwnProperty.call(message, "target"))
                        if (!$util.isInteger(message.target))
                            return "target: integer expected";
                    if (message.rewardChips != null && Object.hasOwnProperty.call(message, "rewardChips"))
                        if (!$util.isInteger(message.rewardChips) && !(message.rewardChips && $util.isInteger(message.rewardChips.low) && $util.isInteger(message.rewardChips.high)))
                            return "rewardChips: integer|Long expected";
                    if (message.rewardPrestigeXp != null && Object.hasOwnProperty.call(message, "rewardPrestigeXp"))
                        if (!$util.isInteger(message.rewardPrestigeXp))
                            return "rewardPrestigeXp: integer expected";
                    if (message.status != null && Object.hasOwnProperty.call(message, "status"))
                        switch (message.status) {
                        default:
                            return "status: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    return null;
                };

                MissionProgress.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.MissionProgress)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.MissionProgress: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.MissionProgress();
                    if (object.missionId != null)
                        message.missionId = String(object.missionId);
                    if (object.title != null)
                        message.title = String(object.title);
                    if (object.description != null)
                        message.description = String(object.description);
                    if (object.progress != null)
                        message.progress = object.progress >>> 0;
                    if (object.target != null)
                        message.target = object.target >>> 0;
                    if (object.rewardChips != null)
                        if ($util.Long)
                            message.rewardChips = $util.Long.fromValue(object.rewardChips, false);
                        else if (typeof object.rewardChips === "string")
                            message.rewardChips = parseInt(object.rewardChips, 10);
                        else if (typeof object.rewardChips === "number")
                            message.rewardChips = object.rewardChips;
                        else if (typeof object.rewardChips === "object")
                            message.rewardChips = new $util.LongBits(object.rewardChips.low >>> 0, object.rewardChips.high >>> 0).toNumber();
                    if (object.rewardPrestigeXp != null)
                        message.rewardPrestigeXp = object.rewardPrestigeXp >>> 0;
                    switch (object.status) {
                    default:
                        if (typeof object.status === "number") {
                            message.status = object.status;
                            break;
                        }
                        break;
                    case "MISSION_STATUS_UNSPECIFIED":
                    case 0:
                        message.status = 0;
                        break;
                    case "MISSION_IN_PROGRESS":
                    case 1:
                        message.status = 1;
                        break;
                    case "MISSION_COMPLETED":
                    case 2:
                        message.status = 2;
                        break;
                    case "MISSION_CLAIMED":
                    case 3:
                        message.status = 3;
                        break;
                    }
                    return message;
                };

                MissionProgress.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.missionId = "";
                        object.title = "";
                        object.description = "";
                        object.progress = 0;
                        object.target = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.rewardChips = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.rewardChips = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.rewardPrestigeXp = 0;
                        object.status = options.enums === String ? "MISSION_STATUS_UNSPECIFIED" : 0;
                    }
                    if (message.missionId != null && Object.hasOwnProperty.call(message, "missionId"))
                        object.missionId = message.missionId;
                    if (message.title != null && Object.hasOwnProperty.call(message, "title"))
                        object.title = message.title;
                    if (message.description != null && Object.hasOwnProperty.call(message, "description"))
                        object.description = message.description;
                    if (message.progress != null && Object.hasOwnProperty.call(message, "progress"))
                        object.progress = message.progress;
                    if (message.target != null && Object.hasOwnProperty.call(message, "target"))
                        object.target = message.target;
                    if (message.rewardChips != null && Object.hasOwnProperty.call(message, "rewardChips"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.rewardChips = typeof message.rewardChips === "number" ? BigInt(message.rewardChips) : $util.Long.fromBits(message.rewardChips.low >>> 0, message.rewardChips.high >>> 0, false).toBigInt();
                        else if (typeof message.rewardChips === "number")
                            object.rewardChips = options.longs === String ? String(message.rewardChips) : message.rewardChips;
                        else
                            object.rewardChips = options.longs === String ? $util.Long.prototype.toString.call(message.rewardChips) : options.longs === Number ? new $util.LongBits(message.rewardChips.low >>> 0, message.rewardChips.high >>> 0).toNumber() : message.rewardChips;
                    if (message.rewardPrestigeXp != null && Object.hasOwnProperty.call(message, "rewardPrestigeXp"))
                        object.rewardPrestigeXp = message.rewardPrestigeXp;
                    if (message.status != null && Object.hasOwnProperty.call(message, "status"))
                        object.status = options.enums === String ? $root.velvet_noir.table.v1.MissionStatus[message.status] === undefined ? message.status : $root.velvet_noir.table.v1.MissionStatus[message.status] : message.status;
                    return object;
                };

                MissionProgress.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                MissionProgress.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.MissionProgress";
                };

                return MissionProgress;
            })();

            v1.EvtMissionsUpdate = (function() {

                function EvtMissionsUpdate(properties) {
                    this.missions = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtMissionsUpdate.prototype.playerId = "";
                EvtMissionsUpdate.prototype.missions = $util.emptyArray;

                EvtMissionsUpdate.create = function create(properties) {
                    return new EvtMissionsUpdate(properties);
                };

                EvtMissionsUpdate.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(10).string(message.playerId);
                    if (message.missions != null && message.missions.length)
                        for (let i = 0; i < message.missions.length; ++i)
                            $root.velvet_noir.table.v1.MissionProgress.encode(message.missions[i], writer.uint32(18).fork(), q + 1).ldelim();
                    return writer;
                };

                EvtMissionsUpdate.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtMissionsUpdate();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 2: {
                                if (!(message.missions && message.missions.length))
                                    message.missions = [];
                                message.missions.push($root.velvet_noir.table.v1.MissionProgress.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtMissionsUpdate.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.missions != null && Object.hasOwnProperty.call(message, "missions")) {
                        if (!Array.isArray(message.missions))
                            return "missions: array expected";
                        for (let i = 0; i < message.missions.length; ++i) {
                            let error = $root.velvet_noir.table.v1.MissionProgress.verify(message.missions[i], long + 1);
                            if (error)
                                return "missions." + error;
                        }
                    }
                    return null;
                };

                EvtMissionsUpdate.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtMissionsUpdate)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtMissionsUpdate: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtMissionsUpdate();
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.missions) {
                        if (!Array.isArray(object.missions))
                            throw TypeError(".velvet_noir.table.v1.EvtMissionsUpdate.missions: array expected");
                        message.missions = [];
                        for (let i = 0; i < object.missions.length; ++i) {
                            if (!$util.isObject(object.missions[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtMissionsUpdate.missions: object expected");
                            message.missions[i] = $root.velvet_noir.table.v1.MissionProgress.fromObject(object.missions[i], long + 1);
                        }
                    }
                    return message;
                };

                EvtMissionsUpdate.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.missions = [];
                    if (options.defaults)
                        object.playerId = "";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.missions && message.missions.length) {
                        object.missions = [];
                        for (let j = 0; j < message.missions.length; ++j)
                            object.missions[j] = $root.velvet_noir.table.v1.MissionProgress.toObject(message.missions[j], options, q + 1);
                    }
                    return object;
                };

                EvtMissionsUpdate.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtMissionsUpdate.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtMissionsUpdate";
                };

                return EvtMissionsUpdate;
            })();

            v1.EvtTableServiceBroadcast = (function() {

                function EvtTableServiceBroadcast(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtTableServiceBroadcast.prototype.tableId = "";
                EvtTableServiceBroadcast.prototype.buyerPlayerId = "";
                EvtTableServiceBroadcast.prototype.buyerDisplayName = "";
                EvtTableServiceBroadcast.prototype.item = 0;
                EvtTableServiceBroadcast.prototype.costChips = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtTableServiceBroadcast.prototype.prestigeXpAwarded = 0;
                EvtTableServiceBroadcast.prototype.buffExpiresAtMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                EvtTableServiceBroadcast.create = function create(properties) {
                    return new EvtTableServiceBroadcast(properties);
                };

                EvtTableServiceBroadcast.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(10).string(message.tableId);
                    if (message.buyerPlayerId != null && Object.hasOwnProperty.call(message, "buyerPlayerId"))
                        writer.uint32(18).string(message.buyerPlayerId);
                    if (message.buyerDisplayName != null && Object.hasOwnProperty.call(message, "buyerDisplayName"))
                        writer.uint32(26).string(message.buyerDisplayName);
                    if (message.item != null && Object.hasOwnProperty.call(message, "item"))
                        writer.uint32(32).int32(message.item);
                    if (message.costChips != null && Object.hasOwnProperty.call(message, "costChips"))
                        writer.uint32(40).int64(message.costChips);
                    if (message.prestigeXpAwarded != null && Object.hasOwnProperty.call(message, "prestigeXpAwarded"))
                        writer.uint32(48).uint32(message.prestigeXpAwarded);
                    if (message.buffExpiresAtMs != null && Object.hasOwnProperty.call(message, "buffExpiresAtMs"))
                        writer.uint32(56).int64(message.buffExpiresAtMs);
                    return writer;
                };

                EvtTableServiceBroadcast.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtTableServiceBroadcast();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 2: {
                                message.buyerPlayerId = reader.string();
                                break;
                            }
                        case 3: {
                                message.buyerDisplayName = reader.string();
                                break;
                            }
                        case 4: {
                                message.item = reader.int32();
                                break;
                            }
                        case 5: {
                                message.costChips = reader.int64();
                                break;
                            }
                        case 6: {
                                message.prestigeXpAwarded = reader.uint32();
                                break;
                            }
                        case 7: {
                                message.buffExpiresAtMs = reader.int64();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtTableServiceBroadcast.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.buyerPlayerId != null && Object.hasOwnProperty.call(message, "buyerPlayerId"))
                        if (!$util.isString(message.buyerPlayerId))
                            return "buyerPlayerId: string expected";
                    if (message.buyerDisplayName != null && Object.hasOwnProperty.call(message, "buyerDisplayName"))
                        if (!$util.isString(message.buyerDisplayName))
                            return "buyerDisplayName: string expected";
                    if (message.item != null && Object.hasOwnProperty.call(message, "item"))
                        switch (message.item) {
                        default:
                            return "item: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                            break;
                        }
                    if (message.costChips != null && Object.hasOwnProperty.call(message, "costChips"))
                        if (!$util.isInteger(message.costChips) && !(message.costChips && $util.isInteger(message.costChips.low) && $util.isInteger(message.costChips.high)))
                            return "costChips: integer|Long expected";
                    if (message.prestigeXpAwarded != null && Object.hasOwnProperty.call(message, "prestigeXpAwarded"))
                        if (!$util.isInteger(message.prestigeXpAwarded))
                            return "prestigeXpAwarded: integer expected";
                    if (message.buffExpiresAtMs != null && Object.hasOwnProperty.call(message, "buffExpiresAtMs"))
                        if (!$util.isInteger(message.buffExpiresAtMs) && !(message.buffExpiresAtMs && $util.isInteger(message.buffExpiresAtMs.low) && $util.isInteger(message.buffExpiresAtMs.high)))
                            return "buffExpiresAtMs: integer|Long expected";
                    return null;
                };

                EvtTableServiceBroadcast.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtTableServiceBroadcast)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtTableServiceBroadcast: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtTableServiceBroadcast();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.buyerPlayerId != null)
                        message.buyerPlayerId = String(object.buyerPlayerId);
                    if (object.buyerDisplayName != null)
                        message.buyerDisplayName = String(object.buyerDisplayName);
                    switch (object.item) {
                    default:
                        if (typeof object.item === "number") {
                            message.item = object.item;
                            break;
                        }
                        break;
                    case "TABLE_SERVICE_UNSPECIFIED":
                    case 0:
                        message.item = 0;
                        break;
                    case "VINTAGE_CHAMPAGNE":
                    case 1:
                        message.item = 1;
                        break;
                    case "ESPRESSO_CUP":
                    case 2:
                        message.item = 2;
                        break;
                    case "HAVANA_CIGAR":
                    case 3:
                        message.item = 3;
                        break;
                    }
                    if (object.costChips != null)
                        if ($util.Long)
                            message.costChips = $util.Long.fromValue(object.costChips, false);
                        else if (typeof object.costChips === "string")
                            message.costChips = parseInt(object.costChips, 10);
                        else if (typeof object.costChips === "number")
                            message.costChips = object.costChips;
                        else if (typeof object.costChips === "object")
                            message.costChips = new $util.LongBits(object.costChips.low >>> 0, object.costChips.high >>> 0).toNumber();
                    if (object.prestigeXpAwarded != null)
                        message.prestigeXpAwarded = object.prestigeXpAwarded >>> 0;
                    if (object.buffExpiresAtMs != null)
                        if ($util.Long)
                            message.buffExpiresAtMs = $util.Long.fromValue(object.buffExpiresAtMs, false);
                        else if (typeof object.buffExpiresAtMs === "string")
                            message.buffExpiresAtMs = parseInt(object.buffExpiresAtMs, 10);
                        else if (typeof object.buffExpiresAtMs === "number")
                            message.buffExpiresAtMs = object.buffExpiresAtMs;
                        else if (typeof object.buffExpiresAtMs === "object")
                            message.buffExpiresAtMs = new $util.LongBits(object.buffExpiresAtMs.low >>> 0, object.buffExpiresAtMs.high >>> 0).toNumber();
                    return message;
                };

                EvtTableServiceBroadcast.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        object.tableId = "";
                        object.buyerPlayerId = "";
                        object.buyerDisplayName = "";
                        object.item = options.enums === String ? "TABLE_SERVICE_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.costChips = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.costChips = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.prestigeXpAwarded = 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.buffExpiresAtMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.buffExpiresAtMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    }
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.buyerPlayerId != null && Object.hasOwnProperty.call(message, "buyerPlayerId"))
                        object.buyerPlayerId = message.buyerPlayerId;
                    if (message.buyerDisplayName != null && Object.hasOwnProperty.call(message, "buyerDisplayName"))
                        object.buyerDisplayName = message.buyerDisplayName;
                    if (message.item != null && Object.hasOwnProperty.call(message, "item"))
                        object.item = options.enums === String ? $root.velvet_noir.table.v1.TableServiceItem[message.item] === undefined ? message.item : $root.velvet_noir.table.v1.TableServiceItem[message.item] : message.item;
                    if (message.costChips != null && Object.hasOwnProperty.call(message, "costChips"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.costChips = typeof message.costChips === "number" ? BigInt(message.costChips) : $util.Long.fromBits(message.costChips.low >>> 0, message.costChips.high >>> 0, false).toBigInt();
                        else if (typeof message.costChips === "number")
                            object.costChips = options.longs === String ? String(message.costChips) : message.costChips;
                        else
                            object.costChips = options.longs === String ? $util.Long.prototype.toString.call(message.costChips) : options.longs === Number ? new $util.LongBits(message.costChips.low >>> 0, message.costChips.high >>> 0).toNumber() : message.costChips;
                    if (message.prestigeXpAwarded != null && Object.hasOwnProperty.call(message, "prestigeXpAwarded"))
                        object.prestigeXpAwarded = message.prestigeXpAwarded;
                    if (message.buffExpiresAtMs != null && Object.hasOwnProperty.call(message, "buffExpiresAtMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.buffExpiresAtMs = typeof message.buffExpiresAtMs === "number" ? BigInt(message.buffExpiresAtMs) : $util.Long.fromBits(message.buffExpiresAtMs.low >>> 0, message.buffExpiresAtMs.high >>> 0, false).toBigInt();
                        else if (typeof message.buffExpiresAtMs === "number")
                            object.buffExpiresAtMs = options.longs === String ? String(message.buffExpiresAtMs) : message.buffExpiresAtMs;
                        else
                            object.buffExpiresAtMs = options.longs === String ? $util.Long.prototype.toString.call(message.buffExpiresAtMs) : options.longs === Number ? new $util.LongBits(message.buffExpiresAtMs.low >>> 0, message.buffExpiresAtMs.high >>> 0).toNumber() : message.buffExpiresAtMs;
                    return object;
                };

                EvtTableServiceBroadcast.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtTableServiceBroadcast.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtTableServiceBroadcast";
                };

                return EvtTableServiceBroadcast;
            })();

            v1.EvtSlotSpinResult = (function() {

                function EvtSlotSpinResult(properties) {
                    this.reels = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtSlotSpinResult.prototype.machineId = "";
                EvtSlotSpinResult.prototype.spinId = "";
                EvtSlotSpinResult.prototype.reels = $util.emptyArray;
                EvtSlotSpinResult.prototype.betAmount = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtSlotSpinResult.prototype.payout = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtSlotSpinResult.prototype.isJackpot = false;
                EvtSlotSpinResult.prototype.usedFreeSpin = false;
                EvtSlotSpinResult.prototype.freeSpinsRemaining = 0;
                EvtSlotSpinResult.prototype.serverSeedHash = "";
                EvtSlotSpinResult.prototype.serverSeed = "";

                EvtSlotSpinResult.create = function create(properties) {
                    return new EvtSlotSpinResult(properties);
                };

                EvtSlotSpinResult.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.machineId != null && Object.hasOwnProperty.call(message, "machineId"))
                        writer.uint32(10).string(message.machineId);
                    if (message.spinId != null && Object.hasOwnProperty.call(message, "spinId"))
                        writer.uint32(18).string(message.spinId);
                    if (message.reels != null && message.reels.length)
                        for (let i = 0; i < message.reels.length; ++i)
                            writer.uint32(26).string(message.reels[i]);
                    if (message.betAmount != null && Object.hasOwnProperty.call(message, "betAmount"))
                        writer.uint32(32).int64(message.betAmount);
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        writer.uint32(40).int64(message.payout);
                    if (message.isJackpot != null && Object.hasOwnProperty.call(message, "isJackpot"))
                        writer.uint32(48).bool(message.isJackpot);
                    if (message.usedFreeSpin != null && Object.hasOwnProperty.call(message, "usedFreeSpin"))
                        writer.uint32(56).bool(message.usedFreeSpin);
                    if (message.freeSpinsRemaining != null && Object.hasOwnProperty.call(message, "freeSpinsRemaining"))
                        writer.uint32(64).uint32(message.freeSpinsRemaining);
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        writer.uint32(74).string(message.serverSeedHash);
                    if (message.serverSeed != null && Object.hasOwnProperty.call(message, "serverSeed"))
                        writer.uint32(82).string(message.serverSeed);
                    return writer;
                };

                EvtSlotSpinResult.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtSlotSpinResult();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.machineId = reader.string();
                                break;
                            }
                        case 2: {
                                message.spinId = reader.string();
                                break;
                            }
                        case 3: {
                                if (!(message.reels && message.reels.length))
                                    message.reels = [];
                                message.reels.push(reader.string());
                                break;
                            }
                        case 4: {
                                message.betAmount = reader.int64();
                                break;
                            }
                        case 5: {
                                message.payout = reader.int64();
                                break;
                            }
                        case 6: {
                                message.isJackpot = reader.bool();
                                break;
                            }
                        case 7: {
                                message.usedFreeSpin = reader.bool();
                                break;
                            }
                        case 8: {
                                message.freeSpinsRemaining = reader.uint32();
                                break;
                            }
                        case 9: {
                                message.serverSeedHash = reader.string();
                                break;
                            }
                        case 10: {
                                message.serverSeed = reader.string();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtSlotSpinResult.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.machineId != null && Object.hasOwnProperty.call(message, "machineId"))
                        if (!$util.isString(message.machineId))
                            return "machineId: string expected";
                    if (message.spinId != null && Object.hasOwnProperty.call(message, "spinId"))
                        if (!$util.isString(message.spinId))
                            return "spinId: string expected";
                    if (message.reels != null && Object.hasOwnProperty.call(message, "reels")) {
                        if (!Array.isArray(message.reels))
                            return "reels: array expected";
                        for (let i = 0; i < message.reels.length; ++i)
                            if (!$util.isString(message.reels[i]))
                                return "reels: string[] expected";
                    }
                    if (message.betAmount != null && Object.hasOwnProperty.call(message, "betAmount"))
                        if (!$util.isInteger(message.betAmount) && !(message.betAmount && $util.isInteger(message.betAmount.low) && $util.isInteger(message.betAmount.high)))
                            return "betAmount: integer|Long expected";
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        if (!$util.isInteger(message.payout) && !(message.payout && $util.isInteger(message.payout.low) && $util.isInteger(message.payout.high)))
                            return "payout: integer|Long expected";
                    if (message.isJackpot != null && Object.hasOwnProperty.call(message, "isJackpot"))
                        if (typeof message.isJackpot !== "boolean")
                            return "isJackpot: boolean expected";
                    if (message.usedFreeSpin != null && Object.hasOwnProperty.call(message, "usedFreeSpin"))
                        if (typeof message.usedFreeSpin !== "boolean")
                            return "usedFreeSpin: boolean expected";
                    if (message.freeSpinsRemaining != null && Object.hasOwnProperty.call(message, "freeSpinsRemaining"))
                        if (!$util.isInteger(message.freeSpinsRemaining))
                            return "freeSpinsRemaining: integer expected";
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        if (!$util.isString(message.serverSeedHash))
                            return "serverSeedHash: string expected";
                    if (message.serverSeed != null && Object.hasOwnProperty.call(message, "serverSeed"))
                        if (!$util.isString(message.serverSeed))
                            return "serverSeed: string expected";
                    return null;
                };

                EvtSlotSpinResult.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtSlotSpinResult)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtSlotSpinResult: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtSlotSpinResult();
                    if (object.machineId != null)
                        message.machineId = String(object.machineId);
                    if (object.spinId != null)
                        message.spinId = String(object.spinId);
                    if (object.reels) {
                        if (!Array.isArray(object.reels))
                            throw TypeError(".velvet_noir.table.v1.EvtSlotSpinResult.reels: array expected");
                        message.reels = [];
                        for (let i = 0; i < object.reels.length; ++i)
                            message.reels[i] = String(object.reels[i]);
                    }
                    if (object.betAmount != null)
                        if ($util.Long)
                            message.betAmount = $util.Long.fromValue(object.betAmount, false);
                        else if (typeof object.betAmount === "string")
                            message.betAmount = parseInt(object.betAmount, 10);
                        else if (typeof object.betAmount === "number")
                            message.betAmount = object.betAmount;
                        else if (typeof object.betAmount === "object")
                            message.betAmount = new $util.LongBits(object.betAmount.low >>> 0, object.betAmount.high >>> 0).toNumber();
                    if (object.payout != null)
                        if ($util.Long)
                            message.payout = $util.Long.fromValue(object.payout, false);
                        else if (typeof object.payout === "string")
                            message.payout = parseInt(object.payout, 10);
                        else if (typeof object.payout === "number")
                            message.payout = object.payout;
                        else if (typeof object.payout === "object")
                            message.payout = new $util.LongBits(object.payout.low >>> 0, object.payout.high >>> 0).toNumber();
                    if (object.isJackpot != null)
                        message.isJackpot = Boolean(object.isJackpot);
                    if (object.usedFreeSpin != null)
                        message.usedFreeSpin = Boolean(object.usedFreeSpin);
                    if (object.freeSpinsRemaining != null)
                        message.freeSpinsRemaining = object.freeSpinsRemaining >>> 0;
                    if (object.serverSeedHash != null)
                        message.serverSeedHash = String(object.serverSeedHash);
                    if (object.serverSeed != null)
                        message.serverSeed = String(object.serverSeed);
                    return message;
                };

                EvtSlotSpinResult.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.reels = [];
                    if (options.defaults) {
                        object.machineId = "";
                        object.spinId = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.betAmount = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.betAmount = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.payout = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.payout = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.isJackpot = false;
                        object.usedFreeSpin = false;
                        object.freeSpinsRemaining = 0;
                        object.serverSeedHash = "";
                        object.serverSeed = "";
                    }
                    if (message.machineId != null && Object.hasOwnProperty.call(message, "machineId"))
                        object.machineId = message.machineId;
                    if (message.spinId != null && Object.hasOwnProperty.call(message, "spinId"))
                        object.spinId = message.spinId;
                    if (message.reels && message.reels.length) {
                        object.reels = [];
                        for (let j = 0; j < message.reels.length; ++j)
                            object.reels[j] = message.reels[j];
                    }
                    if (message.betAmount != null && Object.hasOwnProperty.call(message, "betAmount"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.betAmount = typeof message.betAmount === "number" ? BigInt(message.betAmount) : $util.Long.fromBits(message.betAmount.low >>> 0, message.betAmount.high >>> 0, false).toBigInt();
                        else if (typeof message.betAmount === "number")
                            object.betAmount = options.longs === String ? String(message.betAmount) : message.betAmount;
                        else
                            object.betAmount = options.longs === String ? $util.Long.prototype.toString.call(message.betAmount) : options.longs === Number ? new $util.LongBits(message.betAmount.low >>> 0, message.betAmount.high >>> 0).toNumber() : message.betAmount;
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.payout = typeof message.payout === "number" ? BigInt(message.payout) : $util.Long.fromBits(message.payout.low >>> 0, message.payout.high >>> 0, false).toBigInt();
                        else if (typeof message.payout === "number")
                            object.payout = options.longs === String ? String(message.payout) : message.payout;
                        else
                            object.payout = options.longs === String ? $util.Long.prototype.toString.call(message.payout) : options.longs === Number ? new $util.LongBits(message.payout.low >>> 0, message.payout.high >>> 0).toNumber() : message.payout;
                    if (message.isJackpot != null && Object.hasOwnProperty.call(message, "isJackpot"))
                        object.isJackpot = message.isJackpot;
                    if (message.usedFreeSpin != null && Object.hasOwnProperty.call(message, "usedFreeSpin"))
                        object.usedFreeSpin = message.usedFreeSpin;
                    if (message.freeSpinsRemaining != null && Object.hasOwnProperty.call(message, "freeSpinsRemaining"))
                        object.freeSpinsRemaining = message.freeSpinsRemaining;
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        object.serverSeedHash = message.serverSeedHash;
                    if (message.serverSeed != null && Object.hasOwnProperty.call(message, "serverSeed"))
                        object.serverSeed = message.serverSeed;
                    return object;
                };

                EvtSlotSpinResult.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtSlotSpinResult.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtSlotSpinResult";
                };

                return EvtSlotSpinResult;
            })();

            v1.BlackjackHandSnapshot = (function() {

                function BlackjackHandSnapshot(properties) {
                    this.cards = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                BlackjackHandSnapshot.prototype.handIndex = 0;
                BlackjackHandSnapshot.prototype.cards = $util.emptyArray;
                BlackjackHandSnapshot.prototype.bestTotal = 0;
                BlackjackHandSnapshot.prototype.isSoft = false;
                BlackjackHandSnapshot.prototype.isBlackjack = false;
                BlackjackHandSnapshot.prototype.isBusted = false;
                BlackjackHandSnapshot.prototype.isStood = false;
                BlackjackHandSnapshot.prototype.isDoubled = false;
                BlackjackHandSnapshot.prototype.bet = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                BlackjackHandSnapshot.prototype.payout = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                BlackjackHandSnapshot.create = function create(properties) {
                    return new BlackjackHandSnapshot(properties);
                };

                BlackjackHandSnapshot.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handIndex != null && Object.hasOwnProperty.call(message, "handIndex"))
                        writer.uint32(8).uint32(message.handIndex);
                    if (message.cards != null && message.cards.length)
                        for (let i = 0; i < message.cards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.cards[i], writer.uint32(18).fork(), q + 1).ldelim();
                    if (message.bestTotal != null && Object.hasOwnProperty.call(message, "bestTotal"))
                        writer.uint32(24).uint32(message.bestTotal);
                    if (message.isSoft != null && Object.hasOwnProperty.call(message, "isSoft"))
                        writer.uint32(32).bool(message.isSoft);
                    if (message.isBlackjack != null && Object.hasOwnProperty.call(message, "isBlackjack"))
                        writer.uint32(40).bool(message.isBlackjack);
                    if (message.isBusted != null && Object.hasOwnProperty.call(message, "isBusted"))
                        writer.uint32(48).bool(message.isBusted);
                    if (message.isStood != null && Object.hasOwnProperty.call(message, "isStood"))
                        writer.uint32(56).bool(message.isStood);
                    if (message.isDoubled != null && Object.hasOwnProperty.call(message, "isDoubled"))
                        writer.uint32(64).bool(message.isDoubled);
                    if (message.bet != null && Object.hasOwnProperty.call(message, "bet"))
                        writer.uint32(72).int64(message.bet);
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        writer.uint32(80).int64(message.payout);
                    return writer;
                };

                BlackjackHandSnapshot.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.BlackjackHandSnapshot();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                if (!(message.cards && message.cards.length))
                                    message.cards = [];
                                message.cards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 3: {
                                message.bestTotal = reader.uint32();
                                break;
                            }
                        case 4: {
                                message.isSoft = reader.bool();
                                break;
                            }
                        case 5: {
                                message.isBlackjack = reader.bool();
                                break;
                            }
                        case 6: {
                                message.isBusted = reader.bool();
                                break;
                            }
                        case 7: {
                                message.isStood = reader.bool();
                                break;
                            }
                        case 8: {
                                message.isDoubled = reader.bool();
                                break;
                            }
                        case 9: {
                                message.bet = reader.int64();
                                break;
                            }
                        case 10: {
                                message.payout = reader.int64();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                BlackjackHandSnapshot.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handIndex != null && Object.hasOwnProperty.call(message, "handIndex"))
                        if (!$util.isInteger(message.handIndex))
                            return "handIndex: integer expected";
                    if (message.cards != null && Object.hasOwnProperty.call(message, "cards")) {
                        if (!Array.isArray(message.cards))
                            return "cards: array expected";
                        for (let i = 0; i < message.cards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.cards[i], long + 1);
                            if (error)
                                return "cards." + error;
                        }
                    }
                    if (message.bestTotal != null && Object.hasOwnProperty.call(message, "bestTotal"))
                        if (!$util.isInteger(message.bestTotal))
                            return "bestTotal: integer expected";
                    if (message.isSoft != null && Object.hasOwnProperty.call(message, "isSoft"))
                        if (typeof message.isSoft !== "boolean")
                            return "isSoft: boolean expected";
                    if (message.isBlackjack != null && Object.hasOwnProperty.call(message, "isBlackjack"))
                        if (typeof message.isBlackjack !== "boolean")
                            return "isBlackjack: boolean expected";
                    if (message.isBusted != null && Object.hasOwnProperty.call(message, "isBusted"))
                        if (typeof message.isBusted !== "boolean")
                            return "isBusted: boolean expected";
                    if (message.isStood != null && Object.hasOwnProperty.call(message, "isStood"))
                        if (typeof message.isStood !== "boolean")
                            return "isStood: boolean expected";
                    if (message.isDoubled != null && Object.hasOwnProperty.call(message, "isDoubled"))
                        if (typeof message.isDoubled !== "boolean")
                            return "isDoubled: boolean expected";
                    if (message.bet != null && Object.hasOwnProperty.call(message, "bet"))
                        if (!$util.isInteger(message.bet) && !(message.bet && $util.isInteger(message.bet.low) && $util.isInteger(message.bet.high)))
                            return "bet: integer|Long expected";
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        if (!$util.isInteger(message.payout) && !(message.payout && $util.isInteger(message.payout.low) && $util.isInteger(message.payout.high)))
                            return "payout: integer|Long expected";
                    return null;
                };

                BlackjackHandSnapshot.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.BlackjackHandSnapshot)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.BlackjackHandSnapshot: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.BlackjackHandSnapshot();
                    if (object.handIndex != null)
                        message.handIndex = object.handIndex >>> 0;
                    if (object.cards) {
                        if (!Array.isArray(object.cards))
                            throw TypeError(".velvet_noir.table.v1.BlackjackHandSnapshot.cards: array expected");
                        message.cards = [];
                        for (let i = 0; i < object.cards.length; ++i) {
                            if (!$util.isObject(object.cards[i]))
                                throw TypeError(".velvet_noir.table.v1.BlackjackHandSnapshot.cards: object expected");
                            message.cards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.cards[i], long + 1);
                        }
                    }
                    if (object.bestTotal != null)
                        message.bestTotal = object.bestTotal >>> 0;
                    if (object.isSoft != null)
                        message.isSoft = Boolean(object.isSoft);
                    if (object.isBlackjack != null)
                        message.isBlackjack = Boolean(object.isBlackjack);
                    if (object.isBusted != null)
                        message.isBusted = Boolean(object.isBusted);
                    if (object.isStood != null)
                        message.isStood = Boolean(object.isStood);
                    if (object.isDoubled != null)
                        message.isDoubled = Boolean(object.isDoubled);
                    if (object.bet != null)
                        if ($util.Long)
                            message.bet = $util.Long.fromValue(object.bet, false);
                        else if (typeof object.bet === "string")
                            message.bet = parseInt(object.bet, 10);
                        else if (typeof object.bet === "number")
                            message.bet = object.bet;
                        else if (typeof object.bet === "object")
                            message.bet = new $util.LongBits(object.bet.low >>> 0, object.bet.high >>> 0).toNumber();
                    if (object.payout != null)
                        if ($util.Long)
                            message.payout = $util.Long.fromValue(object.payout, false);
                        else if (typeof object.payout === "string")
                            message.payout = parseInt(object.payout, 10);
                        else if (typeof object.payout === "number")
                            message.payout = object.payout;
                        else if (typeof object.payout === "object")
                            message.payout = new $util.LongBits(object.payout.low >>> 0, object.payout.high >>> 0).toNumber();
                    return message;
                };

                BlackjackHandSnapshot.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.cards = [];
                    if (options.defaults) {
                        object.handIndex = 0;
                        object.bestTotal = 0;
                        object.isSoft = false;
                        object.isBlackjack = false;
                        object.isBusted = false;
                        object.isStood = false;
                        object.isDoubled = false;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.bet = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.bet = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.payout = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.payout = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    }
                    if (message.handIndex != null && Object.hasOwnProperty.call(message, "handIndex"))
                        object.handIndex = message.handIndex;
                    if (message.cards && message.cards.length) {
                        object.cards = [];
                        for (let j = 0; j < message.cards.length; ++j)
                            object.cards[j] = $root.velvet_noir.table.v1.Card.toObject(message.cards[j], options, q + 1);
                    }
                    if (message.bestTotal != null && Object.hasOwnProperty.call(message, "bestTotal"))
                        object.bestTotal = message.bestTotal;
                    if (message.isSoft != null && Object.hasOwnProperty.call(message, "isSoft"))
                        object.isSoft = message.isSoft;
                    if (message.isBlackjack != null && Object.hasOwnProperty.call(message, "isBlackjack"))
                        object.isBlackjack = message.isBlackjack;
                    if (message.isBusted != null && Object.hasOwnProperty.call(message, "isBusted"))
                        object.isBusted = message.isBusted;
                    if (message.isStood != null && Object.hasOwnProperty.call(message, "isStood"))
                        object.isStood = message.isStood;
                    if (message.isDoubled != null && Object.hasOwnProperty.call(message, "isDoubled"))
                        object.isDoubled = message.isDoubled;
                    if (message.bet != null && Object.hasOwnProperty.call(message, "bet"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.bet = typeof message.bet === "number" ? BigInt(message.bet) : $util.Long.fromBits(message.bet.low >>> 0, message.bet.high >>> 0, false).toBigInt();
                        else if (typeof message.bet === "number")
                            object.bet = options.longs === String ? String(message.bet) : message.bet;
                        else
                            object.bet = options.longs === String ? $util.Long.prototype.toString.call(message.bet) : options.longs === Number ? new $util.LongBits(message.bet.low >>> 0, message.bet.high >>> 0).toNumber() : message.bet;
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.payout = typeof message.payout === "number" ? BigInt(message.payout) : $util.Long.fromBits(message.payout.low >>> 0, message.payout.high >>> 0, false).toBigInt();
                        else if (typeof message.payout === "number")
                            object.payout = options.longs === String ? String(message.payout) : message.payout;
                        else
                            object.payout = options.longs === String ? $util.Long.prototype.toString.call(message.payout) : options.longs === Number ? new $util.LongBits(message.payout.low >>> 0, message.payout.high >>> 0).toNumber() : message.payout;
                    return object;
                };

                BlackjackHandSnapshot.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                BlackjackHandSnapshot.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.BlackjackHandSnapshot";
                };

                return BlackjackHandSnapshot;
            })();

            v1.BlackjackSeatSnapshot = (function() {

                function BlackjackSeatSnapshot(properties) {
                    this.hands = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                BlackjackSeatSnapshot.prototype.seatIndex = 0;
                BlackjackSeatSnapshot.prototype.playerId = "";
                BlackjackSeatSnapshot.prototype.displayName = "";
                BlackjackSeatSnapshot.prototype.chips = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                BlackjackSeatSnapshot.prototype.insuranceBet = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                BlackjackSeatSnapshot.prototype.activeHandIndex = 0;
                BlackjackSeatSnapshot.prototype.hands = $util.emptyArray;

                BlackjackSeatSnapshot.create = function create(properties) {
                    return new BlackjackSeatSnapshot(properties);
                };

                BlackjackSeatSnapshot.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        writer.uint32(8).uint32(message.seatIndex);
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(18).string(message.playerId);
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        writer.uint32(26).string(message.displayName);
                    if (message.chips != null && Object.hasOwnProperty.call(message, "chips"))
                        writer.uint32(32).int64(message.chips);
                    if (message.insuranceBet != null && Object.hasOwnProperty.call(message, "insuranceBet"))
                        writer.uint32(40).int64(message.insuranceBet);
                    if (message.activeHandIndex != null && Object.hasOwnProperty.call(message, "activeHandIndex"))
                        writer.uint32(48).uint32(message.activeHandIndex);
                    if (message.hands != null && message.hands.length)
                        for (let i = 0; i < message.hands.length; ++i)
                            $root.velvet_noir.table.v1.BlackjackHandSnapshot.encode(message.hands[i], writer.uint32(58).fork(), q + 1).ldelim();
                    return writer;
                };

                BlackjackSeatSnapshot.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.BlackjackSeatSnapshot();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.seatIndex = reader.uint32();
                                break;
                            }
                        case 2: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 3: {
                                message.displayName = reader.string();
                                break;
                            }
                        case 4: {
                                message.chips = reader.int64();
                                break;
                            }
                        case 5: {
                                message.insuranceBet = reader.int64();
                                break;
                            }
                        case 6: {
                                message.activeHandIndex = reader.uint32();
                                break;
                            }
                        case 7: {
                                if (!(message.hands && message.hands.length))
                                    message.hands = [];
                                message.hands.push($root.velvet_noir.table.v1.BlackjackHandSnapshot.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                BlackjackSeatSnapshot.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        if (!$util.isInteger(message.seatIndex))
                            return "seatIndex: integer expected";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        if (!$util.isString(message.displayName))
                            return "displayName: string expected";
                    if (message.chips != null && Object.hasOwnProperty.call(message, "chips"))
                        if (!$util.isInteger(message.chips) && !(message.chips && $util.isInteger(message.chips.low) && $util.isInteger(message.chips.high)))
                            return "chips: integer|Long expected";
                    if (message.insuranceBet != null && Object.hasOwnProperty.call(message, "insuranceBet"))
                        if (!$util.isInteger(message.insuranceBet) && !(message.insuranceBet && $util.isInteger(message.insuranceBet.low) && $util.isInteger(message.insuranceBet.high)))
                            return "insuranceBet: integer|Long expected";
                    if (message.activeHandIndex != null && Object.hasOwnProperty.call(message, "activeHandIndex"))
                        if (!$util.isInteger(message.activeHandIndex))
                            return "activeHandIndex: integer expected";
                    if (message.hands != null && Object.hasOwnProperty.call(message, "hands")) {
                        if (!Array.isArray(message.hands))
                            return "hands: array expected";
                        for (let i = 0; i < message.hands.length; ++i) {
                            let error = $root.velvet_noir.table.v1.BlackjackHandSnapshot.verify(message.hands[i], long + 1);
                            if (error)
                                return "hands." + error;
                        }
                    }
                    return null;
                };

                BlackjackSeatSnapshot.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.BlackjackSeatSnapshot)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.BlackjackSeatSnapshot: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.BlackjackSeatSnapshot();
                    if (object.seatIndex != null)
                        message.seatIndex = object.seatIndex >>> 0;
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    if (object.displayName != null)
                        message.displayName = String(object.displayName);
                    if (object.chips != null)
                        if ($util.Long)
                            message.chips = $util.Long.fromValue(object.chips, false);
                        else if (typeof object.chips === "string")
                            message.chips = parseInt(object.chips, 10);
                        else if (typeof object.chips === "number")
                            message.chips = object.chips;
                        else if (typeof object.chips === "object")
                            message.chips = new $util.LongBits(object.chips.low >>> 0, object.chips.high >>> 0).toNumber();
                    if (object.insuranceBet != null)
                        if ($util.Long)
                            message.insuranceBet = $util.Long.fromValue(object.insuranceBet, false);
                        else if (typeof object.insuranceBet === "string")
                            message.insuranceBet = parseInt(object.insuranceBet, 10);
                        else if (typeof object.insuranceBet === "number")
                            message.insuranceBet = object.insuranceBet;
                        else if (typeof object.insuranceBet === "object")
                            message.insuranceBet = new $util.LongBits(object.insuranceBet.low >>> 0, object.insuranceBet.high >>> 0).toNumber();
                    if (object.activeHandIndex != null)
                        message.activeHandIndex = object.activeHandIndex >>> 0;
                    if (object.hands) {
                        if (!Array.isArray(object.hands))
                            throw TypeError(".velvet_noir.table.v1.BlackjackSeatSnapshot.hands: array expected");
                        message.hands = [];
                        for (let i = 0; i < object.hands.length; ++i) {
                            if (!$util.isObject(object.hands[i]))
                                throw TypeError(".velvet_noir.table.v1.BlackjackSeatSnapshot.hands: object expected");
                            message.hands[i] = $root.velvet_noir.table.v1.BlackjackHandSnapshot.fromObject(object.hands[i], long + 1);
                        }
                    }
                    return message;
                };

                BlackjackSeatSnapshot.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.hands = [];
                    if (options.defaults) {
                        object.seatIndex = 0;
                        object.playerId = "";
                        object.displayName = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.chips = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.chips = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.insuranceBet = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.insuranceBet = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.activeHandIndex = 0;
                    }
                    if (message.seatIndex != null && Object.hasOwnProperty.call(message, "seatIndex"))
                        object.seatIndex = message.seatIndex;
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.displayName != null && Object.hasOwnProperty.call(message, "displayName"))
                        object.displayName = message.displayName;
                    if (message.chips != null && Object.hasOwnProperty.call(message, "chips"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.chips = typeof message.chips === "number" ? BigInt(message.chips) : $util.Long.fromBits(message.chips.low >>> 0, message.chips.high >>> 0, false).toBigInt();
                        else if (typeof message.chips === "number")
                            object.chips = options.longs === String ? String(message.chips) : message.chips;
                        else
                            object.chips = options.longs === String ? $util.Long.prototype.toString.call(message.chips) : options.longs === Number ? new $util.LongBits(message.chips.low >>> 0, message.chips.high >>> 0).toNumber() : message.chips;
                    if (message.insuranceBet != null && Object.hasOwnProperty.call(message, "insuranceBet"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.insuranceBet = typeof message.insuranceBet === "number" ? BigInt(message.insuranceBet) : $util.Long.fromBits(message.insuranceBet.low >>> 0, message.insuranceBet.high >>> 0, false).toBigInt();
                        else if (typeof message.insuranceBet === "number")
                            object.insuranceBet = options.longs === String ? String(message.insuranceBet) : message.insuranceBet;
                        else
                            object.insuranceBet = options.longs === String ? $util.Long.prototype.toString.call(message.insuranceBet) : options.longs === Number ? new $util.LongBits(message.insuranceBet.low >>> 0, message.insuranceBet.high >>> 0).toNumber() : message.insuranceBet;
                    if (message.activeHandIndex != null && Object.hasOwnProperty.call(message, "activeHandIndex"))
                        object.activeHandIndex = message.activeHandIndex;
                    if (message.hands && message.hands.length) {
                        object.hands = [];
                        for (let j = 0; j < message.hands.length; ++j)
                            object.hands[j] = $root.velvet_noir.table.v1.BlackjackHandSnapshot.toObject(message.hands[j], options, q + 1);
                    }
                    return object;
                };

                BlackjackSeatSnapshot.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                BlackjackSeatSnapshot.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.BlackjackSeatSnapshot";
                };

                return BlackjackSeatSnapshot;
            })();

            v1.EvtBlackjackSnapshot = (function() {

                function EvtBlackjackSnapshot(properties) {
                    this.dealerCards = [];
                    this.seats = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtBlackjackSnapshot.prototype.handId = "";
                EvtBlackjackSnapshot.prototype.phase = "";
                EvtBlackjackSnapshot.prototype.activeSeatIndex = 0;
                EvtBlackjackSnapshot.prototype.activeHandIndex = 0;
                EvtBlackjackSnapshot.prototype.dealerCards = $util.emptyArray;
                EvtBlackjackSnapshot.prototype.dealerTotal = 0;
                EvtBlackjackSnapshot.prototype.insuranceOffered = false;
                EvtBlackjackSnapshot.prototype.shoeCardsRemaining = 0;
                EvtBlackjackSnapshot.prototype.serverSeedHash = "";
                EvtBlackjackSnapshot.prototype.seats = $util.emptyArray;

                EvtBlackjackSnapshot.create = function create(properties) {
                    return new EvtBlackjackSnapshot(properties);
                };

                EvtBlackjackSnapshot.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        writer.uint32(10).string(message.handId);
                    if (message.phase != null && Object.hasOwnProperty.call(message, "phase"))
                        writer.uint32(18).string(message.phase);
                    if (message.activeSeatIndex != null && Object.hasOwnProperty.call(message, "activeSeatIndex"))
                        writer.uint32(24).int32(message.activeSeatIndex);
                    if (message.activeHandIndex != null && Object.hasOwnProperty.call(message, "activeHandIndex"))
                        writer.uint32(32).uint32(message.activeHandIndex);
                    if (message.dealerCards != null && message.dealerCards.length)
                        for (let i = 0; i < message.dealerCards.length; ++i)
                            $root.velvet_noir.table.v1.Card.encode(message.dealerCards[i], writer.uint32(42).fork(), q + 1).ldelim();
                    if (message.dealerTotal != null && Object.hasOwnProperty.call(message, "dealerTotal"))
                        writer.uint32(48).uint32(message.dealerTotal);
                    if (message.insuranceOffered != null && Object.hasOwnProperty.call(message, "insuranceOffered"))
                        writer.uint32(56).bool(message.insuranceOffered);
                    if (message.shoeCardsRemaining != null && Object.hasOwnProperty.call(message, "shoeCardsRemaining"))
                        writer.uint32(64).uint32(message.shoeCardsRemaining);
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        writer.uint32(74).string(message.serverSeedHash);
                    if (message.seats != null && message.seats.length)
                        for (let i = 0; i < message.seats.length; ++i)
                            $root.velvet_noir.table.v1.BlackjackSeatSnapshot.encode(message.seats[i], writer.uint32(82).fork(), q + 1).ldelim();
                    return writer;
                };

                EvtBlackjackSnapshot.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtBlackjackSnapshot();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.handId = reader.string();
                                break;
                            }
                        case 2: {
                                message.phase = reader.string();
                                break;
                            }
                        case 3: {
                                message.activeSeatIndex = reader.int32();
                                break;
                            }
                        case 4: {
                                message.activeHandIndex = reader.uint32();
                                break;
                            }
                        case 5: {
                                if (!(message.dealerCards && message.dealerCards.length))
                                    message.dealerCards = [];
                                message.dealerCards.push($root.velvet_noir.table.v1.Card.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        case 6: {
                                message.dealerTotal = reader.uint32();
                                break;
                            }
                        case 7: {
                                message.insuranceOffered = reader.bool();
                                break;
                            }
                        case 8: {
                                message.shoeCardsRemaining = reader.uint32();
                                break;
                            }
                        case 9: {
                                message.serverSeedHash = reader.string();
                                break;
                            }
                        case 10: {
                                if (!(message.seats && message.seats.length))
                                    message.seats = [];
                                message.seats.push($root.velvet_noir.table.v1.BlackjackSeatSnapshot.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtBlackjackSnapshot.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        if (!$util.isString(message.handId))
                            return "handId: string expected";
                    if (message.phase != null && Object.hasOwnProperty.call(message, "phase"))
                        if (!$util.isString(message.phase))
                            return "phase: string expected";
                    if (message.activeSeatIndex != null && Object.hasOwnProperty.call(message, "activeSeatIndex"))
                        if (!$util.isInteger(message.activeSeatIndex))
                            return "activeSeatIndex: integer expected";
                    if (message.activeHandIndex != null && Object.hasOwnProperty.call(message, "activeHandIndex"))
                        if (!$util.isInteger(message.activeHandIndex))
                            return "activeHandIndex: integer expected";
                    if (message.dealerCards != null && Object.hasOwnProperty.call(message, "dealerCards")) {
                        if (!Array.isArray(message.dealerCards))
                            return "dealerCards: array expected";
                        for (let i = 0; i < message.dealerCards.length; ++i) {
                            let error = $root.velvet_noir.table.v1.Card.verify(message.dealerCards[i], long + 1);
                            if (error)
                                return "dealerCards." + error;
                        }
                    }
                    if (message.dealerTotal != null && Object.hasOwnProperty.call(message, "dealerTotal"))
                        if (!$util.isInteger(message.dealerTotal))
                            return "dealerTotal: integer expected";
                    if (message.insuranceOffered != null && Object.hasOwnProperty.call(message, "insuranceOffered"))
                        if (typeof message.insuranceOffered !== "boolean")
                            return "insuranceOffered: boolean expected";
                    if (message.shoeCardsRemaining != null && Object.hasOwnProperty.call(message, "shoeCardsRemaining"))
                        if (!$util.isInteger(message.shoeCardsRemaining))
                            return "shoeCardsRemaining: integer expected";
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        if (!$util.isString(message.serverSeedHash))
                            return "serverSeedHash: string expected";
                    if (message.seats != null && Object.hasOwnProperty.call(message, "seats")) {
                        if (!Array.isArray(message.seats))
                            return "seats: array expected";
                        for (let i = 0; i < message.seats.length; ++i) {
                            let error = $root.velvet_noir.table.v1.BlackjackSeatSnapshot.verify(message.seats[i], long + 1);
                            if (error)
                                return "seats." + error;
                        }
                    }
                    return null;
                };

                EvtBlackjackSnapshot.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtBlackjackSnapshot)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtBlackjackSnapshot: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtBlackjackSnapshot();
                    if (object.handId != null)
                        message.handId = String(object.handId);
                    if (object.phase != null)
                        message.phase = String(object.phase);
                    if (object.activeSeatIndex != null)
                        message.activeSeatIndex = object.activeSeatIndex | 0;
                    if (object.activeHandIndex != null)
                        message.activeHandIndex = object.activeHandIndex >>> 0;
                    if (object.dealerCards) {
                        if (!Array.isArray(object.dealerCards))
                            throw TypeError(".velvet_noir.table.v1.EvtBlackjackSnapshot.dealerCards: array expected");
                        message.dealerCards = [];
                        for (let i = 0; i < object.dealerCards.length; ++i) {
                            if (!$util.isObject(object.dealerCards[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtBlackjackSnapshot.dealerCards: object expected");
                            message.dealerCards[i] = $root.velvet_noir.table.v1.Card.fromObject(object.dealerCards[i], long + 1);
                        }
                    }
                    if (object.dealerTotal != null)
                        message.dealerTotal = object.dealerTotal >>> 0;
                    if (object.insuranceOffered != null)
                        message.insuranceOffered = Boolean(object.insuranceOffered);
                    if (object.shoeCardsRemaining != null)
                        message.shoeCardsRemaining = object.shoeCardsRemaining >>> 0;
                    if (object.serverSeedHash != null)
                        message.serverSeedHash = String(object.serverSeedHash);
                    if (object.seats) {
                        if (!Array.isArray(object.seats))
                            throw TypeError(".velvet_noir.table.v1.EvtBlackjackSnapshot.seats: array expected");
                        message.seats = [];
                        for (let i = 0; i < object.seats.length; ++i) {
                            if (!$util.isObject(object.seats[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtBlackjackSnapshot.seats: object expected");
                            message.seats[i] = $root.velvet_noir.table.v1.BlackjackSeatSnapshot.fromObject(object.seats[i], long + 1);
                        }
                    }
                    return message;
                };

                EvtBlackjackSnapshot.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults) {
                        object.dealerCards = [];
                        object.seats = [];
                    }
                    if (options.defaults) {
                        object.handId = "";
                        object.phase = "";
                        object.activeSeatIndex = 0;
                        object.activeHandIndex = 0;
                        object.dealerTotal = 0;
                        object.insuranceOffered = false;
                        object.shoeCardsRemaining = 0;
                        object.serverSeedHash = "";
                    }
                    if (message.handId != null && Object.hasOwnProperty.call(message, "handId"))
                        object.handId = message.handId;
                    if (message.phase != null && Object.hasOwnProperty.call(message, "phase"))
                        object.phase = message.phase;
                    if (message.activeSeatIndex != null && Object.hasOwnProperty.call(message, "activeSeatIndex"))
                        object.activeSeatIndex = message.activeSeatIndex;
                    if (message.activeHandIndex != null && Object.hasOwnProperty.call(message, "activeHandIndex"))
                        object.activeHandIndex = message.activeHandIndex;
                    if (message.dealerCards && message.dealerCards.length) {
                        object.dealerCards = [];
                        for (let j = 0; j < message.dealerCards.length; ++j)
                            object.dealerCards[j] = $root.velvet_noir.table.v1.Card.toObject(message.dealerCards[j], options, q + 1);
                    }
                    if (message.dealerTotal != null && Object.hasOwnProperty.call(message, "dealerTotal"))
                        object.dealerTotal = message.dealerTotal;
                    if (message.insuranceOffered != null && Object.hasOwnProperty.call(message, "insuranceOffered"))
                        object.insuranceOffered = message.insuranceOffered;
                    if (message.shoeCardsRemaining != null && Object.hasOwnProperty.call(message, "shoeCardsRemaining"))
                        object.shoeCardsRemaining = message.shoeCardsRemaining;
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        object.serverSeedHash = message.serverSeedHash;
                    if (message.seats && message.seats.length) {
                        object.seats = [];
                        for (let j = 0; j < message.seats.length; ++j)
                            object.seats[j] = $root.velvet_noir.table.v1.BlackjackSeatSnapshot.toObject(message.seats[j], options, q + 1);
                    }
                    return object;
                };

                EvtBlackjackSnapshot.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtBlackjackSnapshot.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtBlackjackSnapshot";
                };

                return EvtBlackjackSnapshot;
            })();

            v1.RouletteBetEntry = (function() {

                function RouletteBetEntry(properties) {
                    this.numbers = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                RouletteBetEntry.prototype.playerId = "";
                RouletteBetEntry.prototype.betType = 0;
                RouletteBetEntry.prototype.numbers = $util.emptyArray;
                RouletteBetEntry.prototype.amount = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                RouletteBetEntry.prototype.payout = $util.Long ? $util.Long.fromBits(0,0,false) : 0;

                RouletteBetEntry.create = function create(properties) {
                    return new RouletteBetEntry(properties);
                };

                RouletteBetEntry.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        writer.uint32(10).string(message.playerId);
                    if (message.betType != null && Object.hasOwnProperty.call(message, "betType"))
                        writer.uint32(16).int32(message.betType);
                    if (message.numbers != null && message.numbers.length) {
                        writer.uint32(26).fork();
                        for (let i = 0; i < message.numbers.length; ++i)
                            writer.uint32(message.numbers[i]);
                        writer.ldelim();
                    }
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        writer.uint32(32).int64(message.amount);
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        writer.uint32(40).int64(message.payout);
                    return writer;
                };

                RouletteBetEntry.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.RouletteBetEntry();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.playerId = reader.string();
                                break;
                            }
                        case 2: {
                                message.betType = reader.int32();
                                break;
                            }
                        case 3: {
                                if (!(message.numbers && message.numbers.length))
                                    message.numbers = [];
                                if ((tag & 7) === 2) {
                                    let end2 = reader.uint32() + reader.pos;
                                    if (end2 > reader.len)
                                        throw RangeError("index out of range");
                                    reader.len = end2;
                                    while (reader.pos < end2)
                                        message.numbers.push(reader.uint32());
                                    if (reader.pos !== end2)
                                        throw RangeError("index out of range");
                                    reader.len = end;
                                } else
                                    message.numbers.push(reader.uint32());
                                break;
                            }
                        case 4: {
                                message.amount = reader.int64();
                                break;
                            }
                        case 5: {
                                message.payout = reader.int64();
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                RouletteBetEntry.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        if (!$util.isString(message.playerId))
                            return "playerId: string expected";
                    if (message.betType != null && Object.hasOwnProperty.call(message, "betType"))
                        switch (message.betType) {
                        default:
                            return "betType: enum value expected";
                        case 0:
                        case 1:
                        case 2:
                        case 3:
                        case 4:
                        case 5:
                        case 6:
                        case 7:
                        case 8:
                        case 9:
                        case 10:
                        case 11:
                        case 12:
                        case 13:
                        case 14:
                        case 15:
                        case 16:
                            break;
                        }
                    if (message.numbers != null && Object.hasOwnProperty.call(message, "numbers")) {
                        if (!Array.isArray(message.numbers))
                            return "numbers: array expected";
                        for (let i = 0; i < message.numbers.length; ++i)
                            if (!$util.isInteger(message.numbers[i]))
                                return "numbers: integer[] expected";
                    }
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        if (!$util.isInteger(message.amount) && !(message.amount && $util.isInteger(message.amount.low) && $util.isInteger(message.amount.high)))
                            return "amount: integer|Long expected";
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        if (!$util.isInteger(message.payout) && !(message.payout && $util.isInteger(message.payout.low) && $util.isInteger(message.payout.high)))
                            return "payout: integer|Long expected";
                    return null;
                };

                RouletteBetEntry.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.RouletteBetEntry)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.RouletteBetEntry: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.RouletteBetEntry();
                    if (object.playerId != null)
                        message.playerId = String(object.playerId);
                    switch (object.betType) {
                    default:
                        if (typeof object.betType === "number") {
                            message.betType = object.betType;
                            break;
                        }
                        break;
                    case "ROULETTE_BET_UNSPECIFIED":
                    case 0:
                        message.betType = 0;
                        break;
                    case "STRAIGHT":
                    case 1:
                        message.betType = 1;
                        break;
                    case "SPLIT":
                    case 2:
                        message.betType = 2;
                        break;
                    case "STREET":
                    case 3:
                        message.betType = 3;
                        break;
                    case "CORNER":
                    case 4:
                        message.betType = 4;
                        break;
                    case "RED":
                    case 5:
                        message.betType = 5;
                        break;
                    case "BLACK":
                    case 6:
                        message.betType = 6;
                        break;
                    case "ODD":
                    case 7:
                        message.betType = 7;
                        break;
                    case "EVEN":
                    case 8:
                        message.betType = 8;
                        break;
                    case "DOZEN_1":
                    case 9:
                        message.betType = 9;
                        break;
                    case "DOZEN_2":
                    case 10:
                        message.betType = 10;
                        break;
                    case "DOZEN_3":
                    case 11:
                        message.betType = 11;
                        break;
                    case "COLUMN_1":
                    case 12:
                        message.betType = 12;
                        break;
                    case "COLUMN_2":
                    case 13:
                        message.betType = 13;
                        break;
                    case "COLUMN_3":
                    case 14:
                        message.betType = 14;
                        break;
                    case "LOW_1_18":
                    case 15:
                        message.betType = 15;
                        break;
                    case "HIGH_19_36":
                    case 16:
                        message.betType = 16;
                        break;
                    }
                    if (object.numbers) {
                        if (!Array.isArray(object.numbers))
                            throw TypeError(".velvet_noir.table.v1.RouletteBetEntry.numbers: array expected");
                        message.numbers = [];
                        for (let i = 0; i < object.numbers.length; ++i)
                            message.numbers[i] = object.numbers[i] >>> 0;
                    }
                    if (object.amount != null)
                        if ($util.Long)
                            message.amount = $util.Long.fromValue(object.amount, false);
                        else if (typeof object.amount === "string")
                            message.amount = parseInt(object.amount, 10);
                        else if (typeof object.amount === "number")
                            message.amount = object.amount;
                        else if (typeof object.amount === "object")
                            message.amount = new $util.LongBits(object.amount.low >>> 0, object.amount.high >>> 0).toNumber();
                    if (object.payout != null)
                        if ($util.Long)
                            message.payout = $util.Long.fromValue(object.payout, false);
                        else if (typeof object.payout === "string")
                            message.payout = parseInt(object.payout, 10);
                        else if (typeof object.payout === "number")
                            message.payout = object.payout;
                        else if (typeof object.payout === "object")
                            message.payout = new $util.LongBits(object.payout.low >>> 0, object.payout.high >>> 0).toNumber();
                    return message;
                };

                RouletteBetEntry.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.numbers = [];
                    if (options.defaults) {
                        object.playerId = "";
                        object.betType = options.enums === String ? "ROULETTE_BET_UNSPECIFIED" : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.amount = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.amount = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.payout = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.payout = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                    }
                    if (message.playerId != null && Object.hasOwnProperty.call(message, "playerId"))
                        object.playerId = message.playerId;
                    if (message.betType != null && Object.hasOwnProperty.call(message, "betType"))
                        object.betType = options.enums === String ? $root.velvet_noir.table.v1.RouletteBetType[message.betType] === undefined ? message.betType : $root.velvet_noir.table.v1.RouletteBetType[message.betType] : message.betType;
                    if (message.numbers && message.numbers.length) {
                        object.numbers = [];
                        for (let j = 0; j < message.numbers.length; ++j)
                            object.numbers[j] = message.numbers[j];
                    }
                    if (message.amount != null && Object.hasOwnProperty.call(message, "amount"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.amount = typeof message.amount === "number" ? BigInt(message.amount) : $util.Long.fromBits(message.amount.low >>> 0, message.amount.high >>> 0, false).toBigInt();
                        else if (typeof message.amount === "number")
                            object.amount = options.longs === String ? String(message.amount) : message.amount;
                        else
                            object.amount = options.longs === String ? $util.Long.prototype.toString.call(message.amount) : options.longs === Number ? new $util.LongBits(message.amount.low >>> 0, message.amount.high >>> 0).toNumber() : message.amount;
                    if (message.payout != null && Object.hasOwnProperty.call(message, "payout"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.payout = typeof message.payout === "number" ? BigInt(message.payout) : $util.Long.fromBits(message.payout.low >>> 0, message.payout.high >>> 0, false).toBigInt();
                        else if (typeof message.payout === "number")
                            object.payout = options.longs === String ? String(message.payout) : message.payout;
                        else
                            object.payout = options.longs === String ? $util.Long.prototype.toString.call(message.payout) : options.longs === Number ? new $util.LongBits(message.payout.low >>> 0, message.payout.high >>> 0).toNumber() : message.payout;
                    return object;
                };

                RouletteBetEntry.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                RouletteBetEntry.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.RouletteBetEntry";
                };

                return RouletteBetEntry;
            })();

            v1.EvtRouletteSnapshot = (function() {

                function EvtRouletteSnapshot(properties) {
                    this.bets = [];
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                EvtRouletteSnapshot.prototype.roundId = "";
                EvtRouletteSnapshot.prototype.phase = "";
                EvtRouletteSnapshot.prototype.bettingExpiresAtMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                EvtRouletteSnapshot.prototype.winningNumber = 0;
                EvtRouletteSnapshot.prototype.winningColor = "";
                EvtRouletteSnapshot.prototype.serverSeedHash = "";
                EvtRouletteSnapshot.prototype.bets = $util.emptyArray;

                EvtRouletteSnapshot.create = function create(properties) {
                    return new EvtRouletteSnapshot(properties);
                };

                EvtRouletteSnapshot.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.roundId != null && Object.hasOwnProperty.call(message, "roundId"))
                        writer.uint32(10).string(message.roundId);
                    if (message.phase != null && Object.hasOwnProperty.call(message, "phase"))
                        writer.uint32(18).string(message.phase);
                    if (message.bettingExpiresAtMs != null && Object.hasOwnProperty.call(message, "bettingExpiresAtMs"))
                        writer.uint32(24).int64(message.bettingExpiresAtMs);
                    if (message.winningNumber != null && Object.hasOwnProperty.call(message, "winningNumber"))
                        writer.uint32(32).int32(message.winningNumber);
                    if (message.winningColor != null && Object.hasOwnProperty.call(message, "winningColor"))
                        writer.uint32(42).string(message.winningColor);
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        writer.uint32(50).string(message.serverSeedHash);
                    if (message.bets != null && message.bets.length)
                        for (let i = 0; i < message.bets.length; ++i)
                            $root.velvet_noir.table.v1.RouletteBetEntry.encode(message.bets[i], writer.uint32(58).fork(), q + 1).ldelim();
                    return writer;
                };

                EvtRouletteSnapshot.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.EvtRouletteSnapshot();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.roundId = reader.string();
                                break;
                            }
                        case 2: {
                                message.phase = reader.string();
                                break;
                            }
                        case 3: {
                                message.bettingExpiresAtMs = reader.int64();
                                break;
                            }
                        case 4: {
                                message.winningNumber = reader.int32();
                                break;
                            }
                        case 5: {
                                message.winningColor = reader.string();
                                break;
                            }
                        case 6: {
                                message.serverSeedHash = reader.string();
                                break;
                            }
                        case 7: {
                                if (!(message.bets && message.bets.length))
                                    message.bets = [];
                                message.bets.push($root.velvet_noir.table.v1.RouletteBetEntry.decode(reader, reader.uint32(), undefined, long + 1));
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                EvtRouletteSnapshot.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    if (message.roundId != null && Object.hasOwnProperty.call(message, "roundId"))
                        if (!$util.isString(message.roundId))
                            return "roundId: string expected";
                    if (message.phase != null && Object.hasOwnProperty.call(message, "phase"))
                        if (!$util.isString(message.phase))
                            return "phase: string expected";
                    if (message.bettingExpiresAtMs != null && Object.hasOwnProperty.call(message, "bettingExpiresAtMs"))
                        if (!$util.isInteger(message.bettingExpiresAtMs) && !(message.bettingExpiresAtMs && $util.isInteger(message.bettingExpiresAtMs.low) && $util.isInteger(message.bettingExpiresAtMs.high)))
                            return "bettingExpiresAtMs: integer|Long expected";
                    if (message.winningNumber != null && Object.hasOwnProperty.call(message, "winningNumber"))
                        if (!$util.isInteger(message.winningNumber))
                            return "winningNumber: integer expected";
                    if (message.winningColor != null && Object.hasOwnProperty.call(message, "winningColor"))
                        if (!$util.isString(message.winningColor))
                            return "winningColor: string expected";
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        if (!$util.isString(message.serverSeedHash))
                            return "serverSeedHash: string expected";
                    if (message.bets != null && Object.hasOwnProperty.call(message, "bets")) {
                        if (!Array.isArray(message.bets))
                            return "bets: array expected";
                        for (let i = 0; i < message.bets.length; ++i) {
                            let error = $root.velvet_noir.table.v1.RouletteBetEntry.verify(message.bets[i], long + 1);
                            if (error)
                                return "bets." + error;
                        }
                    }
                    return null;
                };

                EvtRouletteSnapshot.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.EvtRouletteSnapshot)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.EvtRouletteSnapshot: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.EvtRouletteSnapshot();
                    if (object.roundId != null)
                        message.roundId = String(object.roundId);
                    if (object.phase != null)
                        message.phase = String(object.phase);
                    if (object.bettingExpiresAtMs != null)
                        if ($util.Long)
                            message.bettingExpiresAtMs = $util.Long.fromValue(object.bettingExpiresAtMs, false);
                        else if (typeof object.bettingExpiresAtMs === "string")
                            message.bettingExpiresAtMs = parseInt(object.bettingExpiresAtMs, 10);
                        else if (typeof object.bettingExpiresAtMs === "number")
                            message.bettingExpiresAtMs = object.bettingExpiresAtMs;
                        else if (typeof object.bettingExpiresAtMs === "object")
                            message.bettingExpiresAtMs = new $util.LongBits(object.bettingExpiresAtMs.low >>> 0, object.bettingExpiresAtMs.high >>> 0).toNumber();
                    if (object.winningNumber != null)
                        message.winningNumber = object.winningNumber | 0;
                    if (object.winningColor != null)
                        message.winningColor = String(object.winningColor);
                    if (object.serverSeedHash != null)
                        message.serverSeedHash = String(object.serverSeedHash);
                    if (object.bets) {
                        if (!Array.isArray(object.bets))
                            throw TypeError(".velvet_noir.table.v1.EvtRouletteSnapshot.bets: array expected");
                        message.bets = [];
                        for (let i = 0; i < object.bets.length; ++i) {
                            if (!$util.isObject(object.bets[i]))
                                throw TypeError(".velvet_noir.table.v1.EvtRouletteSnapshot.bets: object expected");
                            message.bets[i] = $root.velvet_noir.table.v1.RouletteBetEntry.fromObject(object.bets[i], long + 1);
                        }
                    }
                    return message;
                };

                EvtRouletteSnapshot.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.arrays || options.defaults)
                        object.bets = [];
                    if (options.defaults) {
                        object.roundId = "";
                        object.phase = "";
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.bettingExpiresAtMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.bettingExpiresAtMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.winningNumber = 0;
                        object.winningColor = "";
                        object.serverSeedHash = "";
                    }
                    if (message.roundId != null && Object.hasOwnProperty.call(message, "roundId"))
                        object.roundId = message.roundId;
                    if (message.phase != null && Object.hasOwnProperty.call(message, "phase"))
                        object.phase = message.phase;
                    if (message.bettingExpiresAtMs != null && Object.hasOwnProperty.call(message, "bettingExpiresAtMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.bettingExpiresAtMs = typeof message.bettingExpiresAtMs === "number" ? BigInt(message.bettingExpiresAtMs) : $util.Long.fromBits(message.bettingExpiresAtMs.low >>> 0, message.bettingExpiresAtMs.high >>> 0, false).toBigInt();
                        else if (typeof message.bettingExpiresAtMs === "number")
                            object.bettingExpiresAtMs = options.longs === String ? String(message.bettingExpiresAtMs) : message.bettingExpiresAtMs;
                        else
                            object.bettingExpiresAtMs = options.longs === String ? $util.Long.prototype.toString.call(message.bettingExpiresAtMs) : options.longs === Number ? new $util.LongBits(message.bettingExpiresAtMs.low >>> 0, message.bettingExpiresAtMs.high >>> 0).toNumber() : message.bettingExpiresAtMs;
                    if (message.winningNumber != null && Object.hasOwnProperty.call(message, "winningNumber"))
                        object.winningNumber = message.winningNumber;
                    if (message.winningColor != null && Object.hasOwnProperty.call(message, "winningColor"))
                        object.winningColor = message.winningColor;
                    if (message.serverSeedHash != null && Object.hasOwnProperty.call(message, "serverSeedHash"))
                        object.serverSeedHash = message.serverSeedHash;
                    if (message.bets && message.bets.length) {
                        object.bets = [];
                        for (let j = 0; j < message.bets.length; ++j)
                            object.bets[j] = $root.velvet_noir.table.v1.RouletteBetEntry.toObject(message.bets[j], options, q + 1);
                    }
                    return object;
                };

                EvtRouletteSnapshot.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                EvtRouletteSnapshot.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.EvtRouletteSnapshot";
                };

                return EvtRouletteSnapshot;
            })();

            v1.ServerPacket = (function() {

                function ServerPacket(properties) {
                    if (properties)
                        for (let keys = Object.keys(properties), i = 0; i < keys.length; ++i)
                            if (properties[keys[i]] != null && keys[i] !== "__proto__")
                                this[keys[i]] = properties[keys[i]];
                }

                ServerPacket.prototype.sequence = $util.Long ? $util.Long.fromBits(0,0,true) : 0;
                ServerPacket.prototype.serverTimestampMs = $util.Long ? $util.Long.fromBits(0,0,false) : 0;
                ServerPacket.prototype.tableId = "";
                ServerPacket.prototype.actionAck = null;
                ServerPacket.prototype.actionRejected = null;
                ServerPacket.prototype.seedCommitment = null;
                ServerPacket.prototype.seedReveal = null;
                ServerPacket.prototype.tableSnapshot = null;
                ServerPacket.prototype.sideshowPrompt = null;
                ServerPacket.prototype.sideshowResolved = null;
                ServerPacket.prototype.potSettlement = null;
                ServerPacket.prototype.emoteBroadcast = null;
                ServerPacket.prototype.queueUpdate = null;
                ServerPacket.prototype.floorState = null;
                ServerPacket.prototype.privateLobbyState = null;
                ServerPacket.prototype.spectatorReaction = null;
                ServerPacket.prototype.shardHopReady = null;
                ServerPacket.prototype.wardrobeState = null;
                ServerPacket.prototype.missionsUpdate = null;
                ServerPacket.prototype.tableServiceBroadcast = null;
                ServerPacket.prototype.slotSpinResult = null;
                ServerPacket.prototype.blackjackSnapshot = null;
                ServerPacket.prototype.rouletteSnapshot = null;

                let $oneOfFields;

                Object.defineProperty(ServerPacket.prototype, "payload", {
                    get: $util.oneOfGetter($oneOfFields = ["actionAck", "actionRejected", "seedCommitment", "seedReveal", "tableSnapshot", "sideshowPrompt", "sideshowResolved", "potSettlement", "emoteBroadcast", "queueUpdate", "floorState", "privateLobbyState", "spectatorReaction", "shardHopReady", "wardrobeState", "missionsUpdate", "tableServiceBroadcast", "slotSpinResult", "blackjackSnapshot", "rouletteSnapshot"]),
                    set: $util.oneOfSetter($oneOfFields)
                });

                ServerPacket.create = function create(properties) {
                    return new ServerPacket(properties);
                };

                ServerPacket.encode = function encode(message, writer, q) {
                    if (!writer)
                        writer = $Writer.create();
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    if (message.sequence != null && Object.hasOwnProperty.call(message, "sequence"))
                        writer.uint32(8).uint64(message.sequence);
                    if (message.serverTimestampMs != null && Object.hasOwnProperty.call(message, "serverTimestampMs"))
                        writer.uint32(16).int64(message.serverTimestampMs);
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        writer.uint32(26).string(message.tableId);
                    if (message.actionAck != null && Object.hasOwnProperty.call(message, "actionAck"))
                        $root.velvet_noir.table.v1.ResActionAck.encode(message.actionAck, writer.uint32(82).fork(), q + 1).ldelim();
                    if (message.actionRejected != null && Object.hasOwnProperty.call(message, "actionRejected"))
                        $root.velvet_noir.table.v1.ErrActionRejected.encode(message.actionRejected, writer.uint32(90).fork(), q + 1).ldelim();
                    if (message.seedCommitment != null && Object.hasOwnProperty.call(message, "seedCommitment"))
                        $root.velvet_noir.table.v1.EvtSeedCommitment.encode(message.seedCommitment, writer.uint32(98).fork(), q + 1).ldelim();
                    if (message.seedReveal != null && Object.hasOwnProperty.call(message, "seedReveal"))
                        $root.velvet_noir.table.v1.EvtSeedReveal.encode(message.seedReveal, writer.uint32(106).fork(), q + 1).ldelim();
                    if (message.tableSnapshot != null && Object.hasOwnProperty.call(message, "tableSnapshot"))
                        $root.velvet_noir.table.v1.EvtTableSnapshot.encode(message.tableSnapshot, writer.uint32(114).fork(), q + 1).ldelim();
                    if (message.sideshowPrompt != null && Object.hasOwnProperty.call(message, "sideshowPrompt"))
                        $root.velvet_noir.table.v1.EvtSideshowPrompt.encode(message.sideshowPrompt, writer.uint32(122).fork(), q + 1).ldelim();
                    if (message.sideshowResolved != null && Object.hasOwnProperty.call(message, "sideshowResolved"))
                        $root.velvet_noir.table.v1.EvtSideshowResolved.encode(message.sideshowResolved, writer.uint32(130).fork(), q + 1).ldelim();
                    if (message.potSettlement != null && Object.hasOwnProperty.call(message, "potSettlement"))
                        $root.velvet_noir.table.v1.EvtPotSettlement.encode(message.potSettlement, writer.uint32(138).fork(), q + 1).ldelim();
                    if (message.emoteBroadcast != null && Object.hasOwnProperty.call(message, "emoteBroadcast"))
                        $root.velvet_noir.table.v1.EvtEmoteBroadcast.encode(message.emoteBroadcast, writer.uint32(146).fork(), q + 1).ldelim();
                    if (message.queueUpdate != null && Object.hasOwnProperty.call(message, "queueUpdate"))
                        $root.velvet_noir.table.v1.EvtQueueUpdate.encode(message.queueUpdate, writer.uint32(154).fork(), q + 1).ldelim();
                    if (message.floorState != null && Object.hasOwnProperty.call(message, "floorState"))
                        $root.velvet_noir.table.v1.EvtFloorState.encode(message.floorState, writer.uint32(162).fork(), q + 1).ldelim();
                    if (message.privateLobbyState != null && Object.hasOwnProperty.call(message, "privateLobbyState"))
                        $root.velvet_noir.table.v1.EvtPrivateLobbyState.encode(message.privateLobbyState, writer.uint32(170).fork(), q + 1).ldelim();
                    if (message.spectatorReaction != null && Object.hasOwnProperty.call(message, "spectatorReaction"))
                        $root.velvet_noir.table.v1.EvtSpectatorReaction.encode(message.spectatorReaction, writer.uint32(178).fork(), q + 1).ldelim();
                    if (message.shardHopReady != null && Object.hasOwnProperty.call(message, "shardHopReady"))
                        $root.velvet_noir.table.v1.EvtShardHopReady.encode(message.shardHopReady, writer.uint32(186).fork(), q + 1).ldelim();
                    if (message.wardrobeState != null && Object.hasOwnProperty.call(message, "wardrobeState"))
                        $root.velvet_noir.table.v1.EvtWardrobeState.encode(message.wardrobeState, writer.uint32(194).fork(), q + 1).ldelim();
                    if (message.missionsUpdate != null && Object.hasOwnProperty.call(message, "missionsUpdate"))
                        $root.velvet_noir.table.v1.EvtMissionsUpdate.encode(message.missionsUpdate, writer.uint32(202).fork(), q + 1).ldelim();
                    if (message.tableServiceBroadcast != null && Object.hasOwnProperty.call(message, "tableServiceBroadcast"))
                        $root.velvet_noir.table.v1.EvtTableServiceBroadcast.encode(message.tableServiceBroadcast, writer.uint32(210).fork(), q + 1).ldelim();
                    if (message.slotSpinResult != null && Object.hasOwnProperty.call(message, "slotSpinResult"))
                        $root.velvet_noir.table.v1.EvtSlotSpinResult.encode(message.slotSpinResult, writer.uint32(218).fork(), q + 1).ldelim();
                    if (message.blackjackSnapshot != null && Object.hasOwnProperty.call(message, "blackjackSnapshot"))
                        $root.velvet_noir.table.v1.EvtBlackjackSnapshot.encode(message.blackjackSnapshot, writer.uint32(226).fork(), q + 1).ldelim();
                    if (message.rouletteSnapshot != null && Object.hasOwnProperty.call(message, "rouletteSnapshot"))
                        $root.velvet_noir.table.v1.EvtRouletteSnapshot.encode(message.rouletteSnapshot, writer.uint32(234).fork(), q + 1).ldelim();
                    return writer;
                };

                ServerPacket.decode = function decode(reader, length, error, long) {
                    if (!(reader instanceof $Reader))
                        reader = $Reader.create(reader);
                    if (long === undefined)
                        long = 0;
                    if (long > $Reader.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let end, message;
                    if (length === undefined)
                        end = reader.len;
                    else {
                        end = reader.pos + length;
                        if (end > reader.len)
                            throw RangeError("index out of range");
                        length = reader.len;
                        reader.len = end;
                    }
                    message = new $root.velvet_noir.table.v1.ServerPacket();
                    while (reader.pos < end) {
                        let tag = reader.uint32();
                        if (tag === error)
                            break;
                        switch (tag >>> 3) {
                        case 1: {
                                message.sequence = reader.uint64();
                                break;
                            }
                        case 2: {
                                message.serverTimestampMs = reader.int64();
                                break;
                            }
                        case 3: {
                                message.tableId = reader.string();
                                break;
                            }
                        case 10: {
                                message.actionAck = $root.velvet_noir.table.v1.ResActionAck.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 11: {
                                message.actionRejected = $root.velvet_noir.table.v1.ErrActionRejected.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 12: {
                                message.seedCommitment = $root.velvet_noir.table.v1.EvtSeedCommitment.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 13: {
                                message.seedReveal = $root.velvet_noir.table.v1.EvtSeedReveal.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 14: {
                                message.tableSnapshot = $root.velvet_noir.table.v1.EvtTableSnapshot.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 15: {
                                message.sideshowPrompt = $root.velvet_noir.table.v1.EvtSideshowPrompt.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 16: {
                                message.sideshowResolved = $root.velvet_noir.table.v1.EvtSideshowResolved.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 17: {
                                message.potSettlement = $root.velvet_noir.table.v1.EvtPotSettlement.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 18: {
                                message.emoteBroadcast = $root.velvet_noir.table.v1.EvtEmoteBroadcast.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 19: {
                                message.queueUpdate = $root.velvet_noir.table.v1.EvtQueueUpdate.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 20: {
                                message.floorState = $root.velvet_noir.table.v1.EvtFloorState.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 21: {
                                message.privateLobbyState = $root.velvet_noir.table.v1.EvtPrivateLobbyState.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 22: {
                                message.spectatorReaction = $root.velvet_noir.table.v1.EvtSpectatorReaction.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 23: {
                                message.shardHopReady = $root.velvet_noir.table.v1.EvtShardHopReady.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 24: {
                                message.wardrobeState = $root.velvet_noir.table.v1.EvtWardrobeState.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 25: {
                                message.missionsUpdate = $root.velvet_noir.table.v1.EvtMissionsUpdate.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 26: {
                                message.tableServiceBroadcast = $root.velvet_noir.table.v1.EvtTableServiceBroadcast.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 27: {
                                message.slotSpinResult = $root.velvet_noir.table.v1.EvtSlotSpinResult.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 28: {
                                message.blackjackSnapshot = $root.velvet_noir.table.v1.EvtBlackjackSnapshot.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        case 29: {
                                message.rouletteSnapshot = $root.velvet_noir.table.v1.EvtRouletteSnapshot.decode(reader, reader.uint32(), undefined, long + 1);
                                break;
                            }
                        default:
                            reader.skipType(tag & 7, long);
                            break;
                        }
                    }
                    if (length !== undefined) {
                        if (reader.pos !== end)
                            throw RangeError("index out of range");
                        reader.len = length;
                    }
                    return message;
                };

                ServerPacket.verify = function verify(message, long) {
                    if (typeof message !== "object" || message === null)
                        return "object expected";
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        return "maximum nesting depth exceeded";
                    let properties = {};
                    if (message.sequence != null && Object.hasOwnProperty.call(message, "sequence"))
                        if (!$util.isInteger(message.sequence) && !(message.sequence && $util.isInteger(message.sequence.low) && $util.isInteger(message.sequence.high)))
                            return "sequence: integer|Long expected";
                    if (message.serverTimestampMs != null && Object.hasOwnProperty.call(message, "serverTimestampMs"))
                        if (!$util.isInteger(message.serverTimestampMs) && !(message.serverTimestampMs && $util.isInteger(message.serverTimestampMs.low) && $util.isInteger(message.serverTimestampMs.high)))
                            return "serverTimestampMs: integer|Long expected";
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        if (!$util.isString(message.tableId))
                            return "tableId: string expected";
                    if (message.actionAck != null && Object.hasOwnProperty.call(message, "actionAck")) {
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ResActionAck.verify(message.actionAck, long + 1);
                            if (error)
                                return "actionAck." + error;
                        }
                    }
                    if (message.actionRejected != null && Object.hasOwnProperty.call(message, "actionRejected")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.ErrActionRejected.verify(message.actionRejected, long + 1);
                            if (error)
                                return "actionRejected." + error;
                        }
                    }
                    if (message.seedCommitment != null && Object.hasOwnProperty.call(message, "seedCommitment")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtSeedCommitment.verify(message.seedCommitment, long + 1);
                            if (error)
                                return "seedCommitment." + error;
                        }
                    }
                    if (message.seedReveal != null && Object.hasOwnProperty.call(message, "seedReveal")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtSeedReveal.verify(message.seedReveal, long + 1);
                            if (error)
                                return "seedReveal." + error;
                        }
                    }
                    if (message.tableSnapshot != null && Object.hasOwnProperty.call(message, "tableSnapshot")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtTableSnapshot.verify(message.tableSnapshot, long + 1);
                            if (error)
                                return "tableSnapshot." + error;
                        }
                    }
                    if (message.sideshowPrompt != null && Object.hasOwnProperty.call(message, "sideshowPrompt")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtSideshowPrompt.verify(message.sideshowPrompt, long + 1);
                            if (error)
                                return "sideshowPrompt." + error;
                        }
                    }
                    if (message.sideshowResolved != null && Object.hasOwnProperty.call(message, "sideshowResolved")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtSideshowResolved.verify(message.sideshowResolved, long + 1);
                            if (error)
                                return "sideshowResolved." + error;
                        }
                    }
                    if (message.potSettlement != null && Object.hasOwnProperty.call(message, "potSettlement")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtPotSettlement.verify(message.potSettlement, long + 1);
                            if (error)
                                return "potSettlement." + error;
                        }
                    }
                    if (message.emoteBroadcast != null && Object.hasOwnProperty.call(message, "emoteBroadcast")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtEmoteBroadcast.verify(message.emoteBroadcast, long + 1);
                            if (error)
                                return "emoteBroadcast." + error;
                        }
                    }
                    if (message.queueUpdate != null && Object.hasOwnProperty.call(message, "queueUpdate")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtQueueUpdate.verify(message.queueUpdate, long + 1);
                            if (error)
                                return "queueUpdate." + error;
                        }
                    }
                    if (message.floorState != null && Object.hasOwnProperty.call(message, "floorState")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtFloorState.verify(message.floorState, long + 1);
                            if (error)
                                return "floorState." + error;
                        }
                    }
                    if (message.privateLobbyState != null && Object.hasOwnProperty.call(message, "privateLobbyState")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtPrivateLobbyState.verify(message.privateLobbyState, long + 1);
                            if (error)
                                return "privateLobbyState." + error;
                        }
                    }
                    if (message.spectatorReaction != null && Object.hasOwnProperty.call(message, "spectatorReaction")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtSpectatorReaction.verify(message.spectatorReaction, long + 1);
                            if (error)
                                return "spectatorReaction." + error;
                        }
                    }
                    if (message.shardHopReady != null && Object.hasOwnProperty.call(message, "shardHopReady")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtShardHopReady.verify(message.shardHopReady, long + 1);
                            if (error)
                                return "shardHopReady." + error;
                        }
                    }
                    if (message.wardrobeState != null && Object.hasOwnProperty.call(message, "wardrobeState")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtWardrobeState.verify(message.wardrobeState, long + 1);
                            if (error)
                                return "wardrobeState." + error;
                        }
                    }
                    if (message.missionsUpdate != null && Object.hasOwnProperty.call(message, "missionsUpdate")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtMissionsUpdate.verify(message.missionsUpdate, long + 1);
                            if (error)
                                return "missionsUpdate." + error;
                        }
                    }
                    if (message.tableServiceBroadcast != null && Object.hasOwnProperty.call(message, "tableServiceBroadcast")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtTableServiceBroadcast.verify(message.tableServiceBroadcast, long + 1);
                            if (error)
                                return "tableServiceBroadcast." + error;
                        }
                    }
                    if (message.slotSpinResult != null && Object.hasOwnProperty.call(message, "slotSpinResult")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtSlotSpinResult.verify(message.slotSpinResult, long + 1);
                            if (error)
                                return "slotSpinResult." + error;
                        }
                    }
                    if (message.blackjackSnapshot != null && Object.hasOwnProperty.call(message, "blackjackSnapshot")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtBlackjackSnapshot.verify(message.blackjackSnapshot, long + 1);
                            if (error)
                                return "blackjackSnapshot." + error;
                        }
                    }
                    if (message.rouletteSnapshot != null && Object.hasOwnProperty.call(message, "rouletteSnapshot")) {
                        if (properties.payload === 1)
                            return "payload: multiple values";
                        properties.payload = 1;
                        {
                            let error = $root.velvet_noir.table.v1.EvtRouletteSnapshot.verify(message.rouletteSnapshot, long + 1);
                            if (error)
                                return "rouletteSnapshot." + error;
                        }
                    }
                    return null;
                };

                ServerPacket.fromObject = function fromObject(object, long) {
                    if (object instanceof $root.velvet_noir.table.v1.ServerPacket)
                        return object;
                    if (!$util.isObject(object))
                        throw TypeError(".velvet_noir.table.v1.ServerPacket: object expected");
                    if (long === undefined)
                        long = 0;
                    if (long > $util.recursionLimit)
                        throw Error("maximum nesting depth exceeded");
                    let message = new $root.velvet_noir.table.v1.ServerPacket();
                    if (object.sequence != null)
                        if ($util.Long)
                            message.sequence = $util.Long.fromValue(object.sequence, true);
                        else if (typeof object.sequence === "string")
                            message.sequence = parseInt(object.sequence, 10);
                        else if (typeof object.sequence === "number")
                            message.sequence = object.sequence;
                        else if (typeof object.sequence === "object")
                            message.sequence = new $util.LongBits(object.sequence.low >>> 0, object.sequence.high >>> 0).toNumber(true);
                    if (object.serverTimestampMs != null)
                        if ($util.Long)
                            message.serverTimestampMs = $util.Long.fromValue(object.serverTimestampMs, false);
                        else if (typeof object.serverTimestampMs === "string")
                            message.serverTimestampMs = parseInt(object.serverTimestampMs, 10);
                        else if (typeof object.serverTimestampMs === "number")
                            message.serverTimestampMs = object.serverTimestampMs;
                        else if (typeof object.serverTimestampMs === "object")
                            message.serverTimestampMs = new $util.LongBits(object.serverTimestampMs.low >>> 0, object.serverTimestampMs.high >>> 0).toNumber();
                    if (object.tableId != null)
                        message.tableId = String(object.tableId);
                    if (object.actionAck != null) {
                        if (!$util.isObject(object.actionAck))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.actionAck: object expected");
                        message.actionAck = $root.velvet_noir.table.v1.ResActionAck.fromObject(object.actionAck, long + 1);
                    }
                    if (object.actionRejected != null) {
                        if (!$util.isObject(object.actionRejected))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.actionRejected: object expected");
                        message.actionRejected = $root.velvet_noir.table.v1.ErrActionRejected.fromObject(object.actionRejected, long + 1);
                    }
                    if (object.seedCommitment != null) {
                        if (!$util.isObject(object.seedCommitment))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.seedCommitment: object expected");
                        message.seedCommitment = $root.velvet_noir.table.v1.EvtSeedCommitment.fromObject(object.seedCommitment, long + 1);
                    }
                    if (object.seedReveal != null) {
                        if (!$util.isObject(object.seedReveal))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.seedReveal: object expected");
                        message.seedReveal = $root.velvet_noir.table.v1.EvtSeedReveal.fromObject(object.seedReveal, long + 1);
                    }
                    if (object.tableSnapshot != null) {
                        if (!$util.isObject(object.tableSnapshot))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.tableSnapshot: object expected");
                        message.tableSnapshot = $root.velvet_noir.table.v1.EvtTableSnapshot.fromObject(object.tableSnapshot, long + 1);
                    }
                    if (object.sideshowPrompt != null) {
                        if (!$util.isObject(object.sideshowPrompt))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.sideshowPrompt: object expected");
                        message.sideshowPrompt = $root.velvet_noir.table.v1.EvtSideshowPrompt.fromObject(object.sideshowPrompt, long + 1);
                    }
                    if (object.sideshowResolved != null) {
                        if (!$util.isObject(object.sideshowResolved))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.sideshowResolved: object expected");
                        message.sideshowResolved = $root.velvet_noir.table.v1.EvtSideshowResolved.fromObject(object.sideshowResolved, long + 1);
                    }
                    if (object.potSettlement != null) {
                        if (!$util.isObject(object.potSettlement))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.potSettlement: object expected");
                        message.potSettlement = $root.velvet_noir.table.v1.EvtPotSettlement.fromObject(object.potSettlement, long + 1);
                    }
                    if (object.emoteBroadcast != null) {
                        if (!$util.isObject(object.emoteBroadcast))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.emoteBroadcast: object expected");
                        message.emoteBroadcast = $root.velvet_noir.table.v1.EvtEmoteBroadcast.fromObject(object.emoteBroadcast, long + 1);
                    }
                    if (object.queueUpdate != null) {
                        if (!$util.isObject(object.queueUpdate))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.queueUpdate: object expected");
                        message.queueUpdate = $root.velvet_noir.table.v1.EvtQueueUpdate.fromObject(object.queueUpdate, long + 1);
                    }
                    if (object.floorState != null) {
                        if (!$util.isObject(object.floorState))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.floorState: object expected");
                        message.floorState = $root.velvet_noir.table.v1.EvtFloorState.fromObject(object.floorState, long + 1);
                    }
                    if (object.privateLobbyState != null) {
                        if (!$util.isObject(object.privateLobbyState))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.privateLobbyState: object expected");
                        message.privateLobbyState = $root.velvet_noir.table.v1.EvtPrivateLobbyState.fromObject(object.privateLobbyState, long + 1);
                    }
                    if (object.spectatorReaction != null) {
                        if (!$util.isObject(object.spectatorReaction))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.spectatorReaction: object expected");
                        message.spectatorReaction = $root.velvet_noir.table.v1.EvtSpectatorReaction.fromObject(object.spectatorReaction, long + 1);
                    }
                    if (object.shardHopReady != null) {
                        if (!$util.isObject(object.shardHopReady))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.shardHopReady: object expected");
                        message.shardHopReady = $root.velvet_noir.table.v1.EvtShardHopReady.fromObject(object.shardHopReady, long + 1);
                    }
                    if (object.wardrobeState != null) {
                        if (!$util.isObject(object.wardrobeState))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.wardrobeState: object expected");
                        message.wardrobeState = $root.velvet_noir.table.v1.EvtWardrobeState.fromObject(object.wardrobeState, long + 1);
                    }
                    if (object.missionsUpdate != null) {
                        if (!$util.isObject(object.missionsUpdate))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.missionsUpdate: object expected");
                        message.missionsUpdate = $root.velvet_noir.table.v1.EvtMissionsUpdate.fromObject(object.missionsUpdate, long + 1);
                    }
                    if (object.tableServiceBroadcast != null) {
                        if (!$util.isObject(object.tableServiceBroadcast))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.tableServiceBroadcast: object expected");
                        message.tableServiceBroadcast = $root.velvet_noir.table.v1.EvtTableServiceBroadcast.fromObject(object.tableServiceBroadcast, long + 1);
                    }
                    if (object.slotSpinResult != null) {
                        if (!$util.isObject(object.slotSpinResult))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.slotSpinResult: object expected");
                        message.slotSpinResult = $root.velvet_noir.table.v1.EvtSlotSpinResult.fromObject(object.slotSpinResult, long + 1);
                    }
                    if (object.blackjackSnapshot != null) {
                        if (!$util.isObject(object.blackjackSnapshot))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.blackjackSnapshot: object expected");
                        message.blackjackSnapshot = $root.velvet_noir.table.v1.EvtBlackjackSnapshot.fromObject(object.blackjackSnapshot, long + 1);
                    }
                    if (object.rouletteSnapshot != null) {
                        if (!$util.isObject(object.rouletteSnapshot))
                            throw TypeError(".velvet_noir.table.v1.ServerPacket.rouletteSnapshot: object expected");
                        message.rouletteSnapshot = $root.velvet_noir.table.v1.EvtRouletteSnapshot.fromObject(object.rouletteSnapshot, long + 1);
                    }
                    return message;
                };

                ServerPacket.toObject = function toObject(message, options, q) {
                    if (!options)
                        options = {};
                    if (q === undefined)
                        q = 0;
                    if (q > $util.recursionLimit)
                        throw Error("max depth exceeded");
                    let object = {};
                    if (options.defaults) {
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, true);
                            object.sequence = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.sequence = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        if ($util.Long) {
                            let long = new $util.Long(0, 0, false);
                            object.serverTimestampMs = options.longs === String ? long.toString() : options.longs === Number ? long.toNumber() : typeof BigInt !== "undefined" && options.longs === BigInt ? long.toBigInt() : long;
                        } else
                            object.serverTimestampMs = options.longs === String ? "0" : typeof BigInt !== "undefined" && options.longs === BigInt ? BigInt("0") : 0;
                        object.tableId = "";
                    }
                    if (message.sequence != null && Object.hasOwnProperty.call(message, "sequence"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.sequence = typeof message.sequence === "number" ? BigInt(message.sequence) : $util.Long.fromBits(message.sequence.low >>> 0, message.sequence.high >>> 0, true).toBigInt();
                        else if (typeof message.sequence === "number")
                            object.sequence = options.longs === String ? String(message.sequence) : message.sequence;
                        else
                            object.sequence = options.longs === String ? $util.Long.prototype.toString.call(message.sequence) : options.longs === Number ? new $util.LongBits(message.sequence.low >>> 0, message.sequence.high >>> 0).toNumber(true) : message.sequence;
                    if (message.serverTimestampMs != null && Object.hasOwnProperty.call(message, "serverTimestampMs"))
                        if (typeof BigInt !== "undefined" && options.longs === BigInt)
                            object.serverTimestampMs = typeof message.serverTimestampMs === "number" ? BigInt(message.serverTimestampMs) : $util.Long.fromBits(message.serverTimestampMs.low >>> 0, message.serverTimestampMs.high >>> 0, false).toBigInt();
                        else if (typeof message.serverTimestampMs === "number")
                            object.serverTimestampMs = options.longs === String ? String(message.serverTimestampMs) : message.serverTimestampMs;
                        else
                            object.serverTimestampMs = options.longs === String ? $util.Long.prototype.toString.call(message.serverTimestampMs) : options.longs === Number ? new $util.LongBits(message.serverTimestampMs.low >>> 0, message.serverTimestampMs.high >>> 0).toNumber() : message.serverTimestampMs;
                    if (message.tableId != null && Object.hasOwnProperty.call(message, "tableId"))
                        object.tableId = message.tableId;
                    if (message.actionAck != null && Object.hasOwnProperty.call(message, "actionAck")) {
                        object.actionAck = $root.velvet_noir.table.v1.ResActionAck.toObject(message.actionAck, options, q + 1);
                        if (options.oneofs)
                            object.payload = "actionAck";
                    }
                    if (message.actionRejected != null && Object.hasOwnProperty.call(message, "actionRejected")) {
                        object.actionRejected = $root.velvet_noir.table.v1.ErrActionRejected.toObject(message.actionRejected, options, q + 1);
                        if (options.oneofs)
                            object.payload = "actionRejected";
                    }
                    if (message.seedCommitment != null && Object.hasOwnProperty.call(message, "seedCommitment")) {
                        object.seedCommitment = $root.velvet_noir.table.v1.EvtSeedCommitment.toObject(message.seedCommitment, options, q + 1);
                        if (options.oneofs)
                            object.payload = "seedCommitment";
                    }
                    if (message.seedReveal != null && Object.hasOwnProperty.call(message, "seedReveal")) {
                        object.seedReveal = $root.velvet_noir.table.v1.EvtSeedReveal.toObject(message.seedReveal, options, q + 1);
                        if (options.oneofs)
                            object.payload = "seedReveal";
                    }
                    if (message.tableSnapshot != null && Object.hasOwnProperty.call(message, "tableSnapshot")) {
                        object.tableSnapshot = $root.velvet_noir.table.v1.EvtTableSnapshot.toObject(message.tableSnapshot, options, q + 1);
                        if (options.oneofs)
                            object.payload = "tableSnapshot";
                    }
                    if (message.sideshowPrompt != null && Object.hasOwnProperty.call(message, "sideshowPrompt")) {
                        object.sideshowPrompt = $root.velvet_noir.table.v1.EvtSideshowPrompt.toObject(message.sideshowPrompt, options, q + 1);
                        if (options.oneofs)
                            object.payload = "sideshowPrompt";
                    }
                    if (message.sideshowResolved != null && Object.hasOwnProperty.call(message, "sideshowResolved")) {
                        object.sideshowResolved = $root.velvet_noir.table.v1.EvtSideshowResolved.toObject(message.sideshowResolved, options, q + 1);
                        if (options.oneofs)
                            object.payload = "sideshowResolved";
                    }
                    if (message.potSettlement != null && Object.hasOwnProperty.call(message, "potSettlement")) {
                        object.potSettlement = $root.velvet_noir.table.v1.EvtPotSettlement.toObject(message.potSettlement, options, q + 1);
                        if (options.oneofs)
                            object.payload = "potSettlement";
                    }
                    if (message.emoteBroadcast != null && Object.hasOwnProperty.call(message, "emoteBroadcast")) {
                        object.emoteBroadcast = $root.velvet_noir.table.v1.EvtEmoteBroadcast.toObject(message.emoteBroadcast, options, q + 1);
                        if (options.oneofs)
                            object.payload = "emoteBroadcast";
                    }
                    if (message.queueUpdate != null && Object.hasOwnProperty.call(message, "queueUpdate")) {
                        object.queueUpdate = $root.velvet_noir.table.v1.EvtQueueUpdate.toObject(message.queueUpdate, options, q + 1);
                        if (options.oneofs)
                            object.payload = "queueUpdate";
                    }
                    if (message.floorState != null && Object.hasOwnProperty.call(message, "floorState")) {
                        object.floorState = $root.velvet_noir.table.v1.EvtFloorState.toObject(message.floorState, options, q + 1);
                        if (options.oneofs)
                            object.payload = "floorState";
                    }
                    if (message.privateLobbyState != null && Object.hasOwnProperty.call(message, "privateLobbyState")) {
                        object.privateLobbyState = $root.velvet_noir.table.v1.EvtPrivateLobbyState.toObject(message.privateLobbyState, options, q + 1);
                        if (options.oneofs)
                            object.payload = "privateLobbyState";
                    }
                    if (message.spectatorReaction != null && Object.hasOwnProperty.call(message, "spectatorReaction")) {
                        object.spectatorReaction = $root.velvet_noir.table.v1.EvtSpectatorReaction.toObject(message.spectatorReaction, options, q + 1);
                        if (options.oneofs)
                            object.payload = "spectatorReaction";
                    }
                    if (message.shardHopReady != null && Object.hasOwnProperty.call(message, "shardHopReady")) {
                        object.shardHopReady = $root.velvet_noir.table.v1.EvtShardHopReady.toObject(message.shardHopReady, options, q + 1);
                        if (options.oneofs)
                            object.payload = "shardHopReady";
                    }
                    if (message.wardrobeState != null && Object.hasOwnProperty.call(message, "wardrobeState")) {
                        object.wardrobeState = $root.velvet_noir.table.v1.EvtWardrobeState.toObject(message.wardrobeState, options, q + 1);
                        if (options.oneofs)
                            object.payload = "wardrobeState";
                    }
                    if (message.missionsUpdate != null && Object.hasOwnProperty.call(message, "missionsUpdate")) {
                        object.missionsUpdate = $root.velvet_noir.table.v1.EvtMissionsUpdate.toObject(message.missionsUpdate, options, q + 1);
                        if (options.oneofs)
                            object.payload = "missionsUpdate";
                    }
                    if (message.tableServiceBroadcast != null && Object.hasOwnProperty.call(message, "tableServiceBroadcast")) {
                        object.tableServiceBroadcast = $root.velvet_noir.table.v1.EvtTableServiceBroadcast.toObject(message.tableServiceBroadcast, options, q + 1);
                        if (options.oneofs)
                            object.payload = "tableServiceBroadcast";
                    }
                    if (message.slotSpinResult != null && Object.hasOwnProperty.call(message, "slotSpinResult")) {
                        object.slotSpinResult = $root.velvet_noir.table.v1.EvtSlotSpinResult.toObject(message.slotSpinResult, options, q + 1);
                        if (options.oneofs)
                            object.payload = "slotSpinResult";
                    }
                    if (message.blackjackSnapshot != null && Object.hasOwnProperty.call(message, "blackjackSnapshot")) {
                        object.blackjackSnapshot = $root.velvet_noir.table.v1.EvtBlackjackSnapshot.toObject(message.blackjackSnapshot, options, q + 1);
                        if (options.oneofs)
                            object.payload = "blackjackSnapshot";
                    }
                    if (message.rouletteSnapshot != null && Object.hasOwnProperty.call(message, "rouletteSnapshot")) {
                        object.rouletteSnapshot = $root.velvet_noir.table.v1.EvtRouletteSnapshot.toObject(message.rouletteSnapshot, options, q + 1);
                        if (options.oneofs)
                            object.payload = "rouletteSnapshot";
                    }
                    return object;
                };

                ServerPacket.prototype.toJSON = function toJSON() {
                    return this.constructor.toObject(this, $protobuf.util.toJSONOptions);
                };

                ServerPacket.getTypeUrl = function getTypeUrl(typeUrlPrefix) {
                    if (typeUrlPrefix === undefined) {
                        typeUrlPrefix = "type.googleapis.com";
                    }
                    return typeUrlPrefix + "/velvet_noir.table.v1.ServerPacket";
                };

                return ServerPacket;
            })();

            return v1;
        })();

        return table;
    })();

    return velvet_noir;
})();

export { $root as default };
