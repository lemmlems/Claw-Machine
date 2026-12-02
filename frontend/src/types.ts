export type ParticipantStatus = 'INACTIVE' | 'ACTIVE' | 'WON';

export type Participant = {
  id: string;
  name: string;
  status: ParticipantStatus;
  hasWon?: boolean;
  prizeCategoriesWon?: PrizeCategory[];
  hasUncategorizedWin?: boolean;
  role: 'EMPLOYEE' | 'INTERN';
  createdAt: string;
  activatedAt?: string | null;
  invitationUrl?: string;
  qrCode?: string;
};

export type PrizeCategory = 'MINOR' | 'MAJOR' | 'INTERN_GUESTS';

export type Prize = {
  id: string;
  name: string;
  category: PrizeCategory;
  description: string;
  remaining: number;
};

export type HostPayload = {
  event: {
    id: string;
    name: string;
    status: string;
    currentRound: number;
  };
  participants: Participant[];
  prizes: Prize[];
  winner?: {
    participantId: string;
    participantName: string;
    prizeName: string;
    prizeCategory: string;
    message: string;
  } | null;
  gossip: string[];
  publicAddress: {
    url: string;
    isLocal: boolean;
    mode: 'wifi' | 'public' | 'local';
  };
  clawSettings?: {
    prizeCategory: PrizeCategory;
  };
  qrAccess?: {
    openAt: string | null;
    closed: boolean;
  };
};

export type GuestPayload = {
  valid: boolean;
  status?: 'activated' | 'already' | 'invalid' | 'already-won' | 'not-open-yet' | 'closed';
  message: string;
  qrOpenAt?: string | null;
  participant?: {
    name: string;
  };
};
