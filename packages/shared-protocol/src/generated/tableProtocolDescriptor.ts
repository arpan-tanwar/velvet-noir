// Auto-generated from proto/table_protocol.proto — do not edit manually.
export const TABLE_PROTOCOL_DESCRIPTOR = {
  "nested": {
    "velvet_noir": {
      "nested": {
        "table": {
          "nested": {
            "v1": {
              "nested": {
                "ClientIntentType": {
                  "values": {
                    "CLIENT_INTENT_UNSPECIFIED": 0,
                    "REQ_SIT_AT_SEAT": 1,
                    "REQ_TABLE_ACTION": 2,
                    "REQ_LEAVE_SEAT": 3,
                    "REQ_SPECTATE_TABLE": 4,
                    "REQ_SYNC_TABLE": 5,
                    "REQ_QUEUE_TABLE": 6,
                    "REQ_LEAVE_QUEUE": 7,
                    "REQ_SYNC_FLOOR": 8,
                    "REQ_FLOOR_EMOTE": 9,
                    "REQ_SHARD_HOP": 10,
                    "REQ_CREATE_PRIVATE_LOBBY": 11,
                    "REQ_JOIN_PRIVATE_LOBBY": 12,
                    "REQ_UPDATE_LOBBY_CONFIG": 13,
                    "REQ_SPECTATOR_REACTION": 14,
                    "REQ_EQUIP_COSMETIC": 15,
                    "REQ_CLAIM_MISSION": 16,
                    "REQ_ORDER_TABLE_SERVICE": 17,
                    "REQ_CHANGE_FLOOR": 18,
                    "REQ_SLOT_SPIN": 19
                  }
                },
                "GameType": {
                  "values": {
                    "GAME_TYPE_UNSPECIFIED": 0,
                    "TEEN_PATTI": 1,
                    "TEXAS_HOLDEM": 2,
                    "BLACKJACK": 3,
                    "ROULETTE": 4,
                    "SLOTS": 5
                  }
                },
                "TeenPattiVariant": {
                  "values": {
                    "TEEN_PATTI_VARIANT_UNSPECIFIED": 0,
                    "CLASSIC": 1,
                    "MUFLIS": 2,
                    "AK47": 3,
                    "NINE_NINE_NINE": 4,
                    "HUKAM": 5
                  }
                },
                "CasinoFloor": {
                  "values": {
                    "FLOOR_UNSPECIFIED": 0,
                    "VELVET_PARLOR": 1,
                    "NEON_PIT": 2,
                    "CRIMSON_PENTHOUSE": 3
                  }
                },
                "HoldemStreet": {
                  "values": {
                    "STREET_UNSPECIFIED": 0,
                    "PREFLOP": 1,
                    "FLOP": 2,
                    "TURN": 3,
                    "RIVER": 4
                  }
                },
                "TableActionType": {
                  "values": {
                    "TABLE_ACTION_UNSPECIFIED": 0,
                    "PEEK_CARDS": 1,
                    "CALL_BLIND": 2,
                    "RAISE_BLIND": 3,
                    "CHAAL": 4,
                    "RAISE_CHAAL": 5,
                    "PACK_FOLD": 6,
                    "REQUEST_SIDESHOW": 7,
                    "RESPOND_SIDESHOW": 8,
                    "SHOW": 9,
                    "SET_CLIENT_SEED": 10,
                    "CHECK": 11,
                    "CALL": 12,
                    "BET": 13,
                    "RAISE": 14,
                    "ALL_IN": 15,
                    "BJ_HIT": 16,
                    "BJ_STAND": 17,
                    "BJ_DOUBLE_DOWN": 18,
                    "BJ_SPLIT": 19,
                    "BJ_INSURANCE": 20,
                    "BJ_DECLINE_INSURANCE": 21,
                    "BJ_PLACE_BET": 22,
                    "ROULETTE_PLACE_BET": 23,
                    "ROULETTE_CLEAR_BETS": 24,
                    "ROULETTE_SPIN": 25
                  }
                },
                "RouletteBetType": {
                  "values": {
                    "ROULETTE_BET_UNSPECIFIED": 0,
                    "STRAIGHT": 1,
                    "SPLIT": 2,
                    "STREET": 3,
                    "CORNER": 4,
                    "RED": 5,
                    "BLACK": 6,
                    "ODD": 7,
                    "EVEN": 8,
                    "DOZEN_1": 9,
                    "DOZEN_2": 10,
                    "DOZEN_3": 11,
                    "COLUMN_1": 12,
                    "COLUMN_2": 13,
                    "COLUMN_3": 14,
                    "LOW_1_18": 15,
                    "HIGH_19_36": 16
                  }
                },
                "CosmeticSlot": {
                  "values": {
                    "COSMETIC_SLOT_UNSPECIFIED": 0,
                    "SUIT_JACKET": 1,
                    "WRISTWEAR": 2,
                    "JEWELRY_RING": 3,
                    "TABLE_PROP": 4,
                    "CARD_BACK": 5
                  }
                },
                "TableServiceItem": {
                  "values": {
                    "TABLE_SERVICE_UNSPECIFIED": 0,
                    "VINTAGE_CHAMPAGNE": 1,
                    "ESPRESSO_CUP": 2,
                    "HAVANA_CIGAR": 3
                  }
                },
                "MissionStatus": {
                  "values": {
                    "MISSION_STATUS_UNSPECIFIED": 0,
                    "MISSION_IN_PROGRESS": 1,
                    "MISSION_COMPLETED": 2,
                    "MISSION_CLAIMED": 3
                  }
                },
                "TeenPattiState": {
                  "values": {
                    "STATE_UNSPECIFIED": 0,
                    "IDLE": 1,
                    "BOOT_COLLECTION": 2,
                    "DEAL_3_CARDS": 3,
                    "BETTING_LOOP": 4,
                    "SIDESHOW_PENDING": 5,
                    "SHOWDOWN": 6,
                    "POT_SETTLEMENT": 7
                  }
                },
                "CardSuit": {
                  "values": {
                    "SUIT_UNSPECIFIED": 0,
                    "SPADES": 1,
                    "HEARTS": 2,
                    "DIAMONDS": 3,
                    "CLUBS": 4
                  }
                },
                "CardRank": {
                  "values": {
                    "RANK_UNSPECIFIED": 0,
                    "RANK_2": 2,
                    "RANK_3": 3,
                    "RANK_4": 4,
                    "RANK_5": 5,
                    "RANK_6": 6,
                    "RANK_7": 7,
                    "RANK_8": 8,
                    "RANK_9": 9,
                    "RANK_10": 10,
                    "RANK_J": 11,
                    "RANK_Q": 12,
                    "RANK_K": 13,
                    "RANK_A": 14
                  }
                },
                "SeatStatus": {
                  "values": {
                    "SEAT_EMPTY": 0,
                    "SEAT_WAITING": 1,
                    "SEAT_ACTIVE": 2,
                    "SEAT_FOLDED": 3,
                    "SEAT_ALL_IN": 4
                  }
                },
                "RejectionCode": {
                  "values": {
                    "REJECTION_UNSPECIFIED": 0,
                    "MALFORMED_PACKET": 1,
                    "UNAUTHENTICATED": 2,
                    "TABLE_NOT_FOUND": 3,
                    "SEAT_OCCUPIED": 4,
                    "SEAT_OUT_OF_RANGE": 5,
                    "ALREADY_SEATED": 6,
                    "NOT_SEATED": 7,
                    "NOT_YOUR_TURN": 8,
                    "INVALID_STATE": 9,
                    "INVALID_ACTION": 10,
                    "INSUFFICIENT_CHIPS": 11,
                    "BLIND_LIMIT_REACHED": 12,
                    "SIDESHOW_NOT_ALLOWED": 13,
                    "SHOW_NOT_ALLOWED": 14,
                    "RATE_LIMITED": 15,
                    "STALE_HAND": 16,
                    "INVALID_INPUT": 17,
                    "ALREADY_QUEUED": 18,
                    "NOT_QUEUED": 19,
                    "INSUFFICIENT_REPUTATION": 20,
                    "LOBBY_PASS_EXHAUSTED": 21,
                    "ROOM_NOT_FOUND": 22,
                    "NOT_LOBBY_HOST": 23,
                    "SPLIT_LIMIT_REACHED": 24,
                    "INSURANCE_NOT_AVAILABLE": 25,
                    "NO_SHARD_AVAILABLE": 26
                  }
                },
                "ReqSitAtSeat": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "seatIndex": {
                      "type": "uint32",
                      "id": 2
                    },
                    "buyInChips": {
                      "type": "int64",
                      "id": 3
                    },
                    "clientSeed": {
                      "type": "string",
                      "id": 4
                    }
                  }
                },
                "ReqTableAction": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "handId": {
                      "type": "string",
                      "id": 2
                    },
                    "action": {
                      "type": "TableActionType",
                      "id": 3
                    },
                    "amount": {
                      "type": "int64",
                      "id": 4
                    },
                    "acceptSideshow": {
                      "type": "bool",
                      "id": 5
                    },
                    "clientSeed": {
                      "type": "string",
                      "id": 6
                    },
                    "handIndex": {
                      "type": "uint32",
                      "id": 7
                    },
                    "rouletteBetType": {
                      "type": "RouletteBetType",
                      "id": 8
                    },
                    "rouletteNumbers": {
                      "rule": "repeated",
                      "type": "uint32",
                      "id": 9
                    }
                  }
                },
                "ReqLeaveSeat": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    }
                  }
                },
                "ReqSpectateTable": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    }
                  }
                },
                "ReqSyncTable": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    }
                  }
                },
                "ReqQueueTable": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "preferredSeatIndex": {
                      "type": "uint32",
                      "id": 2
                    },
                    "hasPreferredSeat": {
                      "type": "bool",
                      "id": 3
                    }
                  }
                },
                "ReqLeaveQueue": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    }
                  }
                },
                "ReqSyncFloor": {
                  "fields": {
                    "roomCode": {
                      "type": "string",
                      "id": 1
                    },
                    "avatarPreset": {
                      "type": "string",
                      "id": 2
                    }
                  }
                },
                "ReqFloorEmote": {
                  "fields": {
                    "emoteCode": {
                      "type": "string",
                      "id": 1
                    },
                    "tableId": {
                      "type": "string",
                      "id": 2
                    },
                    "message": {
                      "type": "string",
                      "id": 3
                    }
                  }
                },
                "ReqShardHop": {
                  "fields": {
                    "preferredGameType": {
                      "type": "GameType",
                      "id": 1
                    },
                    "targetFloor": {
                      "type": "CasinoFloor",
                      "id": 2
                    }
                  }
                },
                "ReqCreatePrivateLobby": {
                  "fields": {
                    "lobbyName": {
                      "type": "string",
                      "id": 1
                    },
                    "defaultTeenPattiVariant": {
                      "type": "TeenPattiVariant",
                      "id": 2
                    },
                    "startingStack": {
                      "type": "int64",
                      "id": 3
                    },
                    "turnTimerSeconds": {
                      "type": "uint32",
                      "id": 4
                    },
                    "botsEnabled": {
                      "type": "bool",
                      "id": 5
                    },
                    "useVipHostPass": {
                      "type": "bool",
                      "id": 6
                    }
                  }
                },
                "ReqJoinPrivateLobby": {
                  "fields": {
                    "roomCode": {
                      "type": "string",
                      "id": 1
                    }
                  }
                },
                "ReqUpdateLobbyConfig": {
                  "fields": {
                    "roomCode": {
                      "type": "string",
                      "id": 1
                    },
                    "teenPattiVariant": {
                      "type": "TeenPattiVariant",
                      "id": 2
                    },
                    "startingStack": {
                      "type": "int64",
                      "id": 3
                    },
                    "turnTimerSeconds": {
                      "type": "uint32",
                      "id": 4
                    },
                    "botsEnabled": {
                      "type": "bool",
                      "id": 5
                    },
                    "tableId": {
                      "type": "string",
                      "id": 6
                    }
                  }
                },
                "ReqSpectatorReaction": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "reactionCode": {
                      "type": "string",
                      "id": 2
                    }
                  }
                },
                "ReqEquipCosmetic": {
                  "fields": {
                    "slot": {
                      "type": "CosmeticSlot",
                      "id": 1
                    },
                    "itemId": {
                      "type": "string",
                      "id": 2
                    }
                  }
                },
                "ReqClaimMission": {
                  "fields": {
                    "missionId": {
                      "type": "string",
                      "id": 1
                    }
                  }
                },
                "ReqOrderTableService": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "item": {
                      "type": "TableServiceItem",
                      "id": 2
                    }
                  }
                },
                "ReqChangeFloor": {
                  "fields": {
                    "targetFloor": {
                      "type": "CasinoFloor",
                      "id": 1
                    }
                  }
                },
                "ReqSlotSpin": {
                  "fields": {
                    "machineId": {
                      "type": "string",
                      "id": 1
                    },
                    "betAmount": {
                      "type": "int64",
                      "id": 2
                    },
                    "useFreeSpin": {
                      "type": "bool",
                      "id": 3
                    },
                    "clientSeed": {
                      "type": "string",
                      "id": 4
                    }
                  }
                },
                "ClientPacket": {
                  "oneofs": {
                    "payload": {
                      "oneof": [
                        "reqSitAtSeat",
                        "reqTableAction",
                        "reqLeaveSeat",
                        "reqSpectateTable",
                        "reqSyncTable",
                        "reqQueueTable",
                        "reqLeaveQueue",
                        "reqSyncFloor",
                        "reqFloorEmote",
                        "reqShardHop",
                        "reqCreatePrivateLobby",
                        "reqJoinPrivateLobby",
                        "reqUpdateLobbyConfig",
                        "reqSpectatorReaction",
                        "reqEquipCosmetic",
                        "reqClaimMission",
                        "reqOrderTableService",
                        "reqChangeFloor",
                        "reqSlotSpin"
                      ]
                    }
                  },
                  "fields": {
                    "packetId": {
                      "type": "string",
                      "id": 1
                    },
                    "intentType": {
                      "type": "ClientIntentType",
                      "id": 2
                    },
                    "clientTimestampMs": {
                      "type": "int64",
                      "id": 3
                    },
                    "reqSitAtSeat": {
                      "type": "ReqSitAtSeat",
                      "id": 10
                    },
                    "reqTableAction": {
                      "type": "ReqTableAction",
                      "id": 11
                    },
                    "reqLeaveSeat": {
                      "type": "ReqLeaveSeat",
                      "id": 12
                    },
                    "reqSpectateTable": {
                      "type": "ReqSpectateTable",
                      "id": 13
                    },
                    "reqSyncTable": {
                      "type": "ReqSyncTable",
                      "id": 14
                    },
                    "reqQueueTable": {
                      "type": "ReqQueueTable",
                      "id": 15
                    },
                    "reqLeaveQueue": {
                      "type": "ReqLeaveQueue",
                      "id": 16
                    },
                    "reqSyncFloor": {
                      "type": "ReqSyncFloor",
                      "id": 17
                    },
                    "reqFloorEmote": {
                      "type": "ReqFloorEmote",
                      "id": 18
                    },
                    "reqShardHop": {
                      "type": "ReqShardHop",
                      "id": 19
                    },
                    "reqCreatePrivateLobby": {
                      "type": "ReqCreatePrivateLobby",
                      "id": 20
                    },
                    "reqJoinPrivateLobby": {
                      "type": "ReqJoinPrivateLobby",
                      "id": 21
                    },
                    "reqUpdateLobbyConfig": {
                      "type": "ReqUpdateLobbyConfig",
                      "id": 22
                    },
                    "reqSpectatorReaction": {
                      "type": "ReqSpectatorReaction",
                      "id": 23
                    },
                    "reqEquipCosmetic": {
                      "type": "ReqEquipCosmetic",
                      "id": 24
                    },
                    "reqClaimMission": {
                      "type": "ReqClaimMission",
                      "id": 25
                    },
                    "reqOrderTableService": {
                      "type": "ReqOrderTableService",
                      "id": 26
                    },
                    "reqChangeFloor": {
                      "type": "ReqChangeFloor",
                      "id": 27
                    },
                    "reqSlotSpin": {
                      "type": "ReqSlotSpin",
                      "id": 28
                    }
                  }
                },
                "Card": {
                  "fields": {
                    "rank": {
                      "type": "CardRank",
                      "id": 1
                    },
                    "suit": {
                      "type": "CardSuit",
                      "id": 2
                    },
                    "faceUp": {
                      "type": "bool",
                      "id": 3
                    }
                  }
                },
                "SeatSeed": {
                  "fields": {
                    "seatIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "playerId": {
                      "type": "string",
                      "id": 2
                    },
                    "clientSeed": {
                      "type": "string",
                      "id": 3
                    }
                  }
                },
                "SeatSnapshot": {
                  "fields": {
                    "seatIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "playerId": {
                      "type": "string",
                      "id": 2
                    },
                    "displayName": {
                      "type": "string",
                      "id": 3
                    },
                    "status": {
                      "type": "SeatStatus",
                      "id": 4
                    },
                    "chips": {
                      "type": "int64",
                      "id": 5
                    },
                    "totalBet": {
                      "type": "int64",
                      "id": 6
                    },
                    "isSeen": {
                      "type": "bool",
                      "id": 7
                    },
                    "blindTurnsUsed": {
                      "type": "uint32",
                      "id": 8
                    },
                    "clientSeed": {
                      "type": "string",
                      "id": 9
                    },
                    "cards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 10
                    },
                    "handCategory": {
                      "type": "string",
                      "id": 11
                    },
                    "roundBet": {
                      "type": "int64",
                      "id": 12
                    },
                    "isBot": {
                      "type": "bool",
                      "id": 13
                    },
                    "avatarPreset": {
                      "type": "string",
                      "id": 14
                    },
                    "lastAction": {
                      "type": "string",
                      "id": 15
                    }
                  }
                },
                "SideshowSnapshot": {
                  "fields": {
                    "requesterSeatIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "targetSeatIndex": {
                      "type": "uint32",
                      "id": 2
                    },
                    "expiresAtMs": {
                      "type": "int64",
                      "id": 3
                    }
                  }
                },
                "ResActionAck": {
                  "fields": {
                    "packetId": {
                      "type": "string",
                      "id": 1
                    },
                    "handId": {
                      "type": "string",
                      "id": 2
                    },
                    "state": {
                      "type": "TeenPattiState",
                      "id": 3
                    }
                  }
                },
                "ErrActionRejected": {
                  "fields": {
                    "packetId": {
                      "type": "string",
                      "id": 1
                    },
                    "code": {
                      "type": "RejectionCode",
                      "id": 2
                    },
                    "message": {
                      "type": "string",
                      "id": 3
                    }
                  }
                },
                "EvtSeedCommitment": {
                  "fields": {
                    "handId": {
                      "type": "string",
                      "id": 1
                    },
                    "nonce": {
                      "type": "uint64",
                      "id": 2
                    },
                    "serverSeedHash": {
                      "type": "string",
                      "id": 3
                    },
                    "seatedClientSeeds": {
                      "rule": "repeated",
                      "type": "SeatSeed",
                      "id": 4
                    }
                  }
                },
                "EvtSeedReveal": {
                  "fields": {
                    "handId": {
                      "type": "string",
                      "id": 1
                    },
                    "nonce": {
                      "type": "uint64",
                      "id": 2
                    },
                    "serverSeed": {
                      "type": "string",
                      "id": 3
                    },
                    "serverSeedHash": {
                      "type": "string",
                      "id": 4
                    },
                    "concatenatedClientSeeds": {
                      "type": "string",
                      "id": 5
                    },
                    "deckOrder": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 6
                    }
                  }
                },
                "EvtTableSnapshot": {
                  "fields": {
                    "state": {
                      "type": "TeenPattiState",
                      "id": 1
                    },
                    "handId": {
                      "type": "string",
                      "id": 2
                    },
                    "nonce": {
                      "type": "uint64",
                      "id": 3
                    },
                    "bootAmount": {
                      "type": "int64",
                      "id": 4
                    },
                    "pot": {
                      "type": "int64",
                      "id": 5
                    },
                    "currentBlindStake": {
                      "type": "int64",
                      "id": 6
                    },
                    "dealerSeatIndex": {
                      "type": "int32",
                      "id": 7
                    },
                    "activeSeatIndex": {
                      "type": "int32",
                      "id": 8
                    },
                    "turnExpiresAtMs": {
                      "type": "int64",
                      "id": 9
                    },
                    "turnRemainingMs": {
                      "type": "int64",
                      "id": 10
                    },
                    "serverSeedHash": {
                      "type": "string",
                      "id": 11
                    },
                    "seats": {
                      "rule": "repeated",
                      "type": "SeatSnapshot",
                      "id": 12
                    },
                    "sideshow": {
                      "type": "SideshowSnapshot",
                      "id": 13
                    },
                    "spectatorCount": {
                      "type": "uint32",
                      "id": 14
                    },
                    "maxSeats": {
                      "type": "uint32",
                      "id": 15
                    },
                    "maxBlindTurns": {
                      "type": "uint32",
                      "id": 16
                    },
                    "maxBlindStake": {
                      "type": "int64",
                      "id": 17
                    },
                    "gameType": {
                      "type": "GameType",
                      "id": 18
                    },
                    "street": {
                      "type": "HoldemStreet",
                      "id": 19
                    },
                    "communityCards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 20
                    },
                    "smallBlind": {
                      "type": "int64",
                      "id": 21
                    },
                    "bigBlind": {
                      "type": "int64",
                      "id": 22
                    },
                    "currentStreetBet": {
                      "type": "int64",
                      "id": 23
                    },
                    "minRaise": {
                      "type": "int64",
                      "id": 24
                    },
                    "smallBlindSeatIndex": {
                      "type": "int32",
                      "id": 25
                    },
                    "bigBlindSeatIndex": {
                      "type": "int32",
                      "id": 26
                    },
                    "roomCode": {
                      "type": "string",
                      "id": 27
                    },
                    "dealerStatus": {
                      "type": "string",
                      "id": 28
                    },
                    "teenPattiVariant": {
                      "type": "TeenPattiVariant",
                      "id": 29
                    },
                    "hukamWildCard": {
                      "type": "Card",
                      "id": 30
                    },
                    "floor": {
                      "type": "CasinoFloor",
                      "id": 31
                    },
                    "isSpectatorFogOfWar": {
                      "type": "bool",
                      "id": 32
                    },
                    "dealerCards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 33
                    },
                    "winningRouletteNumber": {
                      "type": "uint32",
                      "id": 34
                    }
                  }
                },
                "EvtSideshowPrompt": {
                  "fields": {
                    "handId": {
                      "type": "string",
                      "id": 1
                    },
                    "requesterSeatIndex": {
                      "type": "uint32",
                      "id": 2
                    },
                    "targetSeatIndex": {
                      "type": "uint32",
                      "id": 3
                    },
                    "expiresAtMs": {
                      "type": "int64",
                      "id": 4
                    }
                  }
                },
                "EvtSideshowResolved": {
                  "fields": {
                    "handId": {
                      "type": "string",
                      "id": 1
                    },
                    "requesterSeatIndex": {
                      "type": "uint32",
                      "id": 2
                    },
                    "targetSeatIndex": {
                      "type": "uint32",
                      "id": 3
                    },
                    "accepted": {
                      "type": "bool",
                      "id": 4
                    },
                    "winnerSeatIndex": {
                      "type": "int32",
                      "id": 5
                    },
                    "loserSeatIndex": {
                      "type": "int32",
                      "id": 6
                    },
                    "requesterCards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 7
                    },
                    "targetCards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 8
                    }
                  }
                },
                "PotAward": {
                  "fields": {
                    "potIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "amount": {
                      "type": "int64",
                      "id": 2
                    },
                    "winnerSeatIndices": {
                      "rule": "repeated",
                      "type": "uint32",
                      "id": 3
                    }
                  }
                },
                "ShowdownHand": {
                  "fields": {
                    "seatIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "playerId": {
                      "type": "string",
                      "id": 2
                    },
                    "cards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 3
                    },
                    "handCategory": {
                      "type": "string",
                      "id": 4
                    },
                    "handScore": {
                      "type": "uint32",
                      "id": 5
                    }
                  }
                },
                "EvtPotSettlement": {
                  "fields": {
                    "handId": {
                      "type": "string",
                      "id": 1
                    },
                    "awards": {
                      "rule": "repeated",
                      "type": "PotAward",
                      "id": 2
                    },
                    "showdownHands": {
                      "rule": "repeated",
                      "type": "ShowdownHand",
                      "id": 3
                    },
                    "wonByFold": {
                      "type": "bool",
                      "id": 4
                    }
                  }
                },
                "EvtEmoteBroadcast": {
                  "fields": {
                    "handId": {
                      "type": "string",
                      "id": 1
                    },
                    "seatIndex": {
                      "type": "uint32",
                      "id": 2
                    },
                    "playerId": {
                      "type": "string",
                      "id": 3
                    },
                    "displayName": {
                      "type": "string",
                      "id": 4
                    },
                    "emoteCode": {
                      "type": "string",
                      "id": 5
                    },
                    "message": {
                      "type": "string",
                      "id": 6
                    },
                    "isBot": {
                      "type": "bool",
                      "id": 7
                    }
                  }
                },
                "EvtQueueUpdate": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "queuedPlayerIds": {
                      "rule": "repeated",
                      "type": "string",
                      "id": 2
                    },
                    "availableSeatIndex": {
                      "type": "int32",
                      "id": 3
                    },
                    "nextPlayerId": {
                      "type": "string",
                      "id": 4
                    },
                    "pagerExpiresAtMs": {
                      "type": "int64",
                      "id": 5
                    },
                    "recommendedShardId": {
                      "type": "string",
                      "id": 6
                    }
                  }
                },
                "FloorPlayerMeta": {
                  "fields": {
                    "playerId": {
                      "type": "string",
                      "id": 1
                    },
                    "numericId": {
                      "type": "uint32",
                      "id": 2
                    },
                    "displayName": {
                      "type": "string",
                      "id": 3
                    },
                    "avatarPreset": {
                      "type": "string",
                      "id": 4
                    },
                    "isBot": {
                      "type": "bool",
                      "id": 5
                    },
                    "badge": {
                      "type": "string",
                      "id": 6
                    }
                  }
                },
                "FloorSeatOccupant": {
                  "fields": {
                    "seatIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "playerId": {
                      "type": "string",
                      "id": 2
                    },
                    "displayName": {
                      "type": "string",
                      "id": 3
                    },
                    "avatarPreset": {
                      "type": "string",
                      "id": 4
                    },
                    "isBot": {
                      "type": "bool",
                      "id": 5
                    },
                    "numericId": {
                      "type": "uint32",
                      "id": 6
                    }
                  }
                },
                "FloorTableSummary": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "gameType": {
                      "type": "GameType",
                      "id": 2
                    },
                    "state": {
                      "type": "TeenPattiState",
                      "id": 3
                    },
                    "street": {
                      "type": "HoldemStreet",
                      "id": 4
                    },
                    "pot": {
                      "type": "int64",
                      "id": 5
                    },
                    "occupiedSeats": {
                      "type": "uint32",
                      "id": 6
                    },
                    "maxSeats": {
                      "type": "uint32",
                      "id": 7
                    },
                    "dealerStatus": {
                      "type": "string",
                      "id": 8
                    },
                    "occupants": {
                      "rule": "repeated",
                      "type": "FloorSeatOccupant",
                      "id": 9
                    }
                  }
                },
                "EvtFloorState": {
                  "fields": {
                    "roomCode": {
                      "type": "string",
                      "id": 1
                    },
                    "assignedNumericId": {
                      "type": "uint32",
                      "id": 2
                    },
                    "botsEnabled": {
                      "type": "bool",
                      "id": 3
                    },
                    "players": {
                      "rule": "repeated",
                      "type": "FloorPlayerMeta",
                      "id": 4
                    },
                    "tables": {
                      "rule": "repeated",
                      "type": "FloorTableSummary",
                      "id": 5
                    },
                    "floor": {
                      "type": "CasinoFloor",
                      "id": 6
                    },
                    "shardId": {
                      "type": "string",
                      "id": 7
                    },
                    "isPrivateLobby": {
                      "type": "bool",
                      "id": 8
                    },
                    "freeWeeklyPassesRemaining": {
                      "type": "uint32",
                      "id": 9
                    },
                    "hasVipHostPass": {
                      "type": "bool",
                      "id": 10
                    }
                  }
                },
                "EvtPrivateLobbyState": {
                  "fields": {
                    "roomCode": {
                      "type": "string",
                      "id": 1
                    },
                    "hostPlayerId": {
                      "type": "string",
                      "id": 2
                    },
                    "lobbyName": {
                      "type": "string",
                      "id": 3
                    },
                    "defaultTeenPattiVariant": {
                      "type": "TeenPattiVariant",
                      "id": 4
                    },
                    "startingStack": {
                      "type": "int64",
                      "id": 5
                    },
                    "turnTimerSeconds": {
                      "type": "uint32",
                      "id": 6
                    },
                    "botsEnabled": {
                      "type": "bool",
                      "id": 7
                    },
                    "isVipUnlimited": {
                      "type": "bool",
                      "id": 8
                    },
                    "expiresAtMs": {
                      "type": "int64",
                      "id": 9
                    },
                    "freeWeeklyPassesRemaining": {
                      "type": "uint32",
                      "id": 10
                    }
                  }
                },
                "EvtSpectatorReaction": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "playerId": {
                      "type": "string",
                      "id": 2
                    },
                    "displayName": {
                      "type": "string",
                      "id": 3
                    },
                    "reactionCode": {
                      "type": "string",
                      "id": 4
                    }
                  }
                },
                "EvtShardHopReady": {
                  "fields": {
                    "targetShardId": {
                      "type": "string",
                      "id": 1
                    },
                    "targetTableId": {
                      "type": "string",
                      "id": 2
                    },
                    "gameType": {
                      "type": "GameType",
                      "id": 3
                    },
                    "floor": {
                      "type": "CasinoFloor",
                      "id": 4
                    }
                  }
                },
                "EquippedCosmetic": {
                  "fields": {
                    "slot": {
                      "type": "CosmeticSlot",
                      "id": 1
                    },
                    "itemId": {
                      "type": "string",
                      "id": 2
                    }
                  }
                },
                "EvtWardrobeState": {
                  "fields": {
                    "playerId": {
                      "type": "string",
                      "id": 1
                    },
                    "equipped": {
                      "rule": "repeated",
                      "type": "EquippedCosmetic",
                      "id": 2
                    },
                    "unlockedItemIds": {
                      "rule": "repeated",
                      "type": "string",
                      "id": 3
                    }
                  }
                },
                "MissionProgress": {
                  "fields": {
                    "missionId": {
                      "type": "string",
                      "id": 1
                    },
                    "title": {
                      "type": "string",
                      "id": 2
                    },
                    "description": {
                      "type": "string",
                      "id": 3
                    },
                    "progress": {
                      "type": "uint32",
                      "id": 4
                    },
                    "target": {
                      "type": "uint32",
                      "id": 5
                    },
                    "rewardChips": {
                      "type": "int64",
                      "id": 6
                    },
                    "rewardPrestigeXp": {
                      "type": "uint32",
                      "id": 7
                    },
                    "status": {
                      "type": "MissionStatus",
                      "id": 8
                    }
                  }
                },
                "EvtMissionsUpdate": {
                  "fields": {
                    "playerId": {
                      "type": "string",
                      "id": 1
                    },
                    "missions": {
                      "rule": "repeated",
                      "type": "MissionProgress",
                      "id": 2
                    }
                  }
                },
                "EvtTableServiceBroadcast": {
                  "fields": {
                    "tableId": {
                      "type": "string",
                      "id": 1
                    },
                    "buyerPlayerId": {
                      "type": "string",
                      "id": 2
                    },
                    "buyerDisplayName": {
                      "type": "string",
                      "id": 3
                    },
                    "item": {
                      "type": "TableServiceItem",
                      "id": 4
                    },
                    "costChips": {
                      "type": "int64",
                      "id": 5
                    },
                    "prestigeXpAwarded": {
                      "type": "uint32",
                      "id": 6
                    },
                    "buffExpiresAtMs": {
                      "type": "int64",
                      "id": 7
                    }
                  }
                },
                "EvtSlotSpinResult": {
                  "fields": {
                    "machineId": {
                      "type": "string",
                      "id": 1
                    },
                    "spinId": {
                      "type": "string",
                      "id": 2
                    },
                    "reels": {
                      "rule": "repeated",
                      "type": "string",
                      "id": 3
                    },
                    "betAmount": {
                      "type": "int64",
                      "id": 4
                    },
                    "payout": {
                      "type": "int64",
                      "id": 5
                    },
                    "isJackpot": {
                      "type": "bool",
                      "id": 6
                    },
                    "usedFreeSpin": {
                      "type": "bool",
                      "id": 7
                    },
                    "freeSpinsRemaining": {
                      "type": "uint32",
                      "id": 8
                    },
                    "serverSeedHash": {
                      "type": "string",
                      "id": 9
                    },
                    "serverSeed": {
                      "type": "string",
                      "id": 10
                    }
                  }
                },
                "BlackjackHandSnapshot": {
                  "fields": {
                    "handIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "cards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 2
                    },
                    "bestTotal": {
                      "type": "uint32",
                      "id": 3
                    },
                    "isSoft": {
                      "type": "bool",
                      "id": 4
                    },
                    "isBlackjack": {
                      "type": "bool",
                      "id": 5
                    },
                    "isBusted": {
                      "type": "bool",
                      "id": 6
                    },
                    "isStood": {
                      "type": "bool",
                      "id": 7
                    },
                    "isDoubled": {
                      "type": "bool",
                      "id": 8
                    },
                    "bet": {
                      "type": "int64",
                      "id": 9
                    },
                    "payout": {
                      "type": "int64",
                      "id": 10
                    }
                  }
                },
                "BlackjackSeatSnapshot": {
                  "fields": {
                    "seatIndex": {
                      "type": "uint32",
                      "id": 1
                    },
                    "playerId": {
                      "type": "string",
                      "id": 2
                    },
                    "displayName": {
                      "type": "string",
                      "id": 3
                    },
                    "chips": {
                      "type": "int64",
                      "id": 4
                    },
                    "insuranceBet": {
                      "type": "int64",
                      "id": 5
                    },
                    "activeHandIndex": {
                      "type": "uint32",
                      "id": 6
                    },
                    "hands": {
                      "rule": "repeated",
                      "type": "BlackjackHandSnapshot",
                      "id": 7
                    }
                  }
                },
                "EvtBlackjackSnapshot": {
                  "fields": {
                    "handId": {
                      "type": "string",
                      "id": 1
                    },
                    "phase": {
                      "type": "string",
                      "id": 2
                    },
                    "activeSeatIndex": {
                      "type": "int32",
                      "id": 3
                    },
                    "activeHandIndex": {
                      "type": "uint32",
                      "id": 4
                    },
                    "dealerCards": {
                      "rule": "repeated",
                      "type": "Card",
                      "id": 5
                    },
                    "dealerTotal": {
                      "type": "uint32",
                      "id": 6
                    },
                    "insuranceOffered": {
                      "type": "bool",
                      "id": 7
                    },
                    "shoeCardsRemaining": {
                      "type": "uint32",
                      "id": 8
                    },
                    "serverSeedHash": {
                      "type": "string",
                      "id": 9
                    },
                    "seats": {
                      "rule": "repeated",
                      "type": "BlackjackSeatSnapshot",
                      "id": 10
                    }
                  }
                },
                "RouletteBetEntry": {
                  "fields": {
                    "playerId": {
                      "type": "string",
                      "id": 1
                    },
                    "betType": {
                      "type": "RouletteBetType",
                      "id": 2
                    },
                    "numbers": {
                      "rule": "repeated",
                      "type": "uint32",
                      "id": 3
                    },
                    "amount": {
                      "type": "int64",
                      "id": 4
                    },
                    "payout": {
                      "type": "int64",
                      "id": 5
                    }
                  }
                },
                "EvtRouletteSnapshot": {
                  "fields": {
                    "roundId": {
                      "type": "string",
                      "id": 1
                    },
                    "phase": {
                      "type": "string",
                      "id": 2
                    },
                    "bettingExpiresAtMs": {
                      "type": "int64",
                      "id": 3
                    },
                    "winningNumber": {
                      "type": "int32",
                      "id": 4
                    },
                    "winningColor": {
                      "type": "string",
                      "id": 5
                    },
                    "serverSeedHash": {
                      "type": "string",
                      "id": 6
                    },
                    "bets": {
                      "rule": "repeated",
                      "type": "RouletteBetEntry",
                      "id": 7
                    }
                  }
                },
                "ServerPacket": {
                  "oneofs": {
                    "payload": {
                      "oneof": [
                        "actionAck",
                        "actionRejected",
                        "seedCommitment",
                        "seedReveal",
                        "tableSnapshot",
                        "sideshowPrompt",
                        "sideshowResolved",
                        "potSettlement",
                        "emoteBroadcast",
                        "queueUpdate",
                        "floorState",
                        "privateLobbyState",
                        "spectatorReaction",
                        "shardHopReady",
                        "wardrobeState",
                        "missionsUpdate",
                        "tableServiceBroadcast",
                        "slotSpinResult",
                        "blackjackSnapshot",
                        "rouletteSnapshot"
                      ]
                    }
                  },
                  "fields": {
                    "sequence": {
                      "type": "uint64",
                      "id": 1
                    },
                    "serverTimestampMs": {
                      "type": "int64",
                      "id": 2
                    },
                    "tableId": {
                      "type": "string",
                      "id": 3
                    },
                    "actionAck": {
                      "type": "ResActionAck",
                      "id": 10
                    },
                    "actionRejected": {
                      "type": "ErrActionRejected",
                      "id": 11
                    },
                    "seedCommitment": {
                      "type": "EvtSeedCommitment",
                      "id": 12
                    },
                    "seedReveal": {
                      "type": "EvtSeedReveal",
                      "id": 13
                    },
                    "tableSnapshot": {
                      "type": "EvtTableSnapshot",
                      "id": 14
                    },
                    "sideshowPrompt": {
                      "type": "EvtSideshowPrompt",
                      "id": 15
                    },
                    "sideshowResolved": {
                      "type": "EvtSideshowResolved",
                      "id": 16
                    },
                    "potSettlement": {
                      "type": "EvtPotSettlement",
                      "id": 17
                    },
                    "emoteBroadcast": {
                      "type": "EvtEmoteBroadcast",
                      "id": 18
                    },
                    "queueUpdate": {
                      "type": "EvtQueueUpdate",
                      "id": 19
                    },
                    "floorState": {
                      "type": "EvtFloorState",
                      "id": 20
                    },
                    "privateLobbyState": {
                      "type": "EvtPrivateLobbyState",
                      "id": 21
                    },
                    "spectatorReaction": {
                      "type": "EvtSpectatorReaction",
                      "id": 22
                    },
                    "shardHopReady": {
                      "type": "EvtShardHopReady",
                      "id": 23
                    },
                    "wardrobeState": {
                      "type": "EvtWardrobeState",
                      "id": 24
                    },
                    "missionsUpdate": {
                      "type": "EvtMissionsUpdate",
                      "id": 25
                    },
                    "tableServiceBroadcast": {
                      "type": "EvtTableServiceBroadcast",
                      "id": 26
                    },
                    "slotSpinResult": {
                      "type": "EvtSlotSpinResult",
                      "id": 27
                    },
                    "blackjackSnapshot": {
                      "type": "EvtBlackjackSnapshot",
                      "id": 28
                    },
                    "rouletteSnapshot": {
                      "type": "EvtRouletteSnapshot",
                      "id": 29
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
} as const;
