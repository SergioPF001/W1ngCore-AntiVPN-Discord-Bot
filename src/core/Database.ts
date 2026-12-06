import { MongoClient, type Db, type Collection } from 'mongodb';

export interface TicketDoc {
  _id?: string;
  ticketId: number;
  guildId: string;
  channelId: string;
  userId: string;
  categoryKey: string;
  status: 'open' | 'closed';
  openedAt: Date;
  claimedBy?: string;
  closedBy?: string;
  closedAt?: Date;
  ratingDmSentAt?: Date;
  ratingDmMessageId?: string;
  transcriptUrl?: string;
}

export interface RatingDoc {
  _id?: string;
  ticketId: number;
  userId: string;
  score: number;
  description: string;
  staff?: string;
  createdAt: Date;
}

// Nueva colección para auditoría de transcripts generados
export interface TranscriptDoc {
  _id?: string;
  ticketId: number;
  url: string;
  sourceMessageId?: string; // mensaje en canal de transcripts
  fileName?: string;
  createdAt: Date;
}

export class Database {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  tickets!: Collection<TicketDoc>;
  ratings!: Collection<RatingDoc>;
  counters!: Collection<{ _id: string; seq: number }>;
  transcripts!: Collection<TranscriptDoc>;

  async connect(uri: string, dbName: string) {
    const client = new MongoClient(uri);
    await client.connect();
    this.client = client;
    this.db = client.db(dbName);
    this.tickets = this.db.collection<TicketDoc>('tickets');
    this.ratings = this.db.collection<RatingDoc>('ratings');
    this.counters = this.db.collection<{ _id: string; seq: number }>('counters');
    this.transcripts = this.db.collection<TranscriptDoc>('transcripts');
    // Índices útiles (id único de ticket)
    await this.tickets.createIndex({ ticketId: 1 }, { unique: true }).catch(() => {});
    await this.ratings.createIndex({ ticketId: 1, userId: 1 }, { unique: true }).catch(() => {});
    await this.counters.createIndex({ _id: 1 }, { unique: true }).catch(() => {});
    await this.transcripts.createIndex({ ticketId: 1, createdAt: -1 }).catch(() => {});
  }

  async nextSequence(name: string) {
    // Intento principal: upsert + devolver documento actualizado
    const result = await this.counters.findOneAndUpdate(
      { _id: name },
      { $inc: { seq: 1 } },
      { upsert: true, returnDocument: 'after' as any }
    );
    const value = (result as any)?.value as { _id: string; seq: number } | null | undefined;
    if (value && typeof value.seq === 'number') return value.seq;

    // Fallback: leer el documento tras el upsert
    const doc = await this.counters.findOne({ _id: name });
    if (doc && typeof doc.seq === 'number') return doc.seq;

    // Último recurso: inicializar explícitamente
    await this.counters.updateOne({ _id: name }, { $setOnInsert: { seq: 1 } }, { upsert: true });
    return 1;
  }
}
