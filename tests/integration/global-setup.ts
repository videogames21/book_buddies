import { MongoMemoryReplSet } from "mongodb-memory-server";
import type { TestProject } from "vitest/node";

// One in-memory replica set for the integration run; transactions need a replica set
// (architecture §8.2.8).
let replSet: MongoMemoryReplSet | undefined;

// Release dropped collections' files quickly. Tests drop their database over and over,
// and by default mongod holds every dropped file open for at least 300 seconds, so a
// large run reaches the open-file limit and mongod aborts ("Too many open files").
const releaseDroppedFiles = [
  // Keep no snapshot history; open transactions still keep their own snapshot.
  "--setParameter",
  "minSnapshotHistoryWindowInSeconds=0",
  // Checkpoint every second, not every 60: a drop is only final after a checkpoint.
  "--syncdelay",
  "1",
];

export async function setup(project: TestProject): Promise<void> {
  replSet = await MongoMemoryReplSet.create({
    replSet: {
      count: 1,
      storageEngine: "wiredTiger",
      args: releaseDroppedFiles,
    },
  });
  project.provide("mongoUri", replSet.getUri());
}

export async function teardown(): Promise<void> {
  await replSet?.stop();
}

declare module "vitest" {
  export interface ProvidedContext {
    mongoUri: string;
  }
}
