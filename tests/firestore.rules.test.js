const { readFile } = require("node:fs/promises");
const path = require("node:path");
const {
  after,
  before,
  beforeEach,
  test
} = require("node:test");
const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment
} = require("@firebase/rules-unit-testing");
const {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  where
} = require("firebase/firestore");

const projectId = "demo-statistics-survivor";
const leaderUid = "leader-uid";
const studentAUid = "student-a-uid";
const studentBUid = "student-b-uid";
let testEnvironment;

before(async () => {
  const rules = await readFile(
    path.join(__dirname, "../firestore.rules"),
    "utf8"
  );
  testEnvironment = await initializeTestEnvironment({
    projectId,
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules
    }
  });
});

beforeEach(async () => {
  await testEnvironment.clearFirestore();
  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "games", "ROOM"), {
      ownerUid: leaderUid,
      round: 1,
      votingOpen: true,
      roundComplete: false
    });
    await setDoc(doc(db, "games", "ROOM", "teams", "team-a"), {
      uid: studentAUid,
      name: "Team A",
      normalizedName: "team a",
      nameKey: "team%20a",
      score: 100,
      lastResultId: ""
    });
    await setDoc(doc(db, "games", "ROOM", "teams", "team-b"), {
      uid: studentBUid,
      name: "Team B",
      normalizedName: "team b",
      nameKey: "team%20b",
      score: 100,
      lastResultId: ""
    });
    await setDoc(doc(db, "games", "ROOM", "results", "round1_team-a"), {
      round: 1,
      teamId: "team-a",
      teamName: "Team A",
      choice: "Safe",
      delta: 8,
      score: 108
    });
    await setDoc(doc(db, "games", "ROOM", "results", "round1_team-b"), {
      round: 1,
      teamId: "team-b",
      teamName: "Team B",
      choice: "Safe",
      delta: 8,
      score: 108
    });
  });
});

after(async () => {
  await testEnvironment?.cleanup();
});

function studentDb(uid) {
  return testEnvironment.authenticatedContext(uid, {
    firebase: { sign_in_provider: "anonymous" }
  }).firestore();
}

function leaderDb(uid = leaderUid, email = "aaron.beshears@gmail.com") {
  return testEnvironment.authenticatedContext(uid, {
    email,
    email_verified: true,
    firebase: { sign_in_provider: "google.com" }
  }).firestore();
}

test("students can fetch a game but cannot enumerate games", async () => {
  const db = studentDb(studentAUid);

  await assertSucceeds(getDoc(doc(db, "games", "ROOM")));
  await assertFails(getDocs(collection(db, "games")));
});

test("students can create a team and name reservation atomically", async () => {
  const db = studentDb(studentAUid);
  const teamId = "new-team";
  const nameKey = "aaron";
  const reservationRef = doc(
    db,
    "games",
    "ROOM",
    "teamNames",
    nameKey
  );
  const teamRef = doc(db, "games", "ROOM", "teams", teamId);

  await assertSucceeds(
    runTransaction(db, async (transaction) => {
      const reservation = await transaction.get(reservationRef);
      if (reservation.exists()) {
        return false;
      }

      transaction.set(reservationRef, {
        teamId,
        name: "Aaron",
        nameKey,
        uid: studentAUid
      });
      transaction.set(teamRef, {
        uid: studentAUid,
        name: "Aaron",
        normalizedName: "aaron",
        nameKey,
        score: 100,
        lastResultId: ""
      });
      return true;
    })
  );

  await assertFails(
    setDoc(doc(db, "games", "ROOM", "teams", "orphan"), {
      uid: studentAUid,
      name: "Orphan",
      normalizedName: "orphan",
      nameKey: "orphan",
      score: 100,
      lastResultId: ""
    })
  );
});

test("leaders can list only games owned by the signed-in UID", async () => {
  const db = leaderDb();

  await assertSucceeds(
    getDocs(
      query(
        collection(db, "games"),
        where("ownerUid", "==", leaderUid)
      )
    )
  );
  await assertFails(getDocs(collection(db, "games")));
  await assertFails(
    getDocs(
      query(
        collection(db, "games"),
        where("ownerUid", "==", "another-leader")
      )
    )
  );
  await assertFails(
    getDoc(doc(leaderDb("unauthorized", "other@example.com"), "games", "ROOM"))
  );
});

test("leaders can create games after checking that the code is unused", async () => {
  const db = leaderDb();
  const gameRef = doc(db, "games", "NEW-ROOM");

  await assertSucceeds(
    runTransaction(db, async (transaction) => {
      const game = await transaction.get(gameRef);
      if (game.exists()) {
        return false;
      }

      transaction.set(gameRef, {
        ownerUid: leaderUid,
        round: 1,
        votingOpen: false,
        roundComplete: false
      });
      return true;
    })
  );
});

test("leaders can update score only with its matching round result", async () => {
  const db = leaderDb();
  const teamRef = doc(db, "games", "ROOM", "teams", "team-a");
  const resultId = "round1_team-a-new";
  const resultRef = doc(db, "games", "ROOM", "results", resultId);

  await assertSucceeds(
    runTransaction(db, async (transaction) => {
      transaction.update(teamRef, {
        score: 108,
        lastResultId: resultId
      });
      transaction.set(resultRef, {
        round: 1,
        teamId: "team-a",
        teamName: "Team A",
        choice: "Safe",
        roll: 0.5,
        rewardChance: 1,
        delta: 8,
        score: 108,
        timestamp: Date.now()
      });
    })
  );

  await assertFails(
    setDoc(doc(db, "games", "ROOM", "results", "forged"), {
      round: 1,
      teamId: "team-a",
      teamName: "Team A",
      choice: "Safe",
      roll: 0.5,
      rewardChance: 1,
      delta: 8,
      score: 108,
      timestamp: Date.now()
    })
  );
});

test("students can read only their own team and results", async () => {
  const db = studentDb(studentAUid);

  await assertSucceeds(
    getDoc(doc(db, "games", "ROOM", "teams", "team-a"))
  );
  await assertFails(
    getDoc(doc(db, "games", "ROOM", "teams", "team-b"))
  );
  await assertFails(getDocs(collection(db, "games", "ROOM", "teams")));
  await assertSucceeds(
    getDocs(
      query(
        collection(db, "games", "ROOM", "results"),
        where("teamId", "==", "team-a")
      )
    )
  );
  await assertFails(
    getDoc(doc(db, "games", "ROOM", "results", "round1_team-b"))
  );
});

test("students can vote for their own team only while voting is open", async () => {
  const db = studentDb(studentAUid);
  const roundRef = doc(db, "games", "ROOM", "votes", "round01");
  const voteRef = doc(
    db,
    "games",
    "ROOM",
    "votes",
    "round01",
    "teams",
    "team-a"
  );

  await assertSucceeds(
    runTransaction(db, async (transaction) => {
      transaction.set(roundRef, { round: 1 }, { merge: true });
      transaction.set(voteRef, {
        teamId: "team-a",
        teamName: "Team A",
        choice: "Explorer",
        round: 1,
        timestamp: Date.now()
      });
    })
  );

  await assertFails(
    setDoc(
      doc(db, "games", "ROOM", "votes", "round01", "teams", "team-b"),
      {
        teamId: "team-b",
        teamName: "Team B",
        choice: "Safe",
        round: 1,
        timestamp: Date.now()
      }
    )
  );
  await assertFails(
    setDoc(doc(db, "games", "ROOM", "teams", "team-a"), {
      uid: studentAUid,
      name: "Changed",
      score: 999
    })
  );
  await assertFails(
    setDoc(doc(db, "games", "ROOM", "results", "forged"), {
      teamId: "team-a"
    })
  );

  await testEnvironment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "games", "ROOM"), {
      ownerUid: leaderUid,
      round: 1,
      votingOpen: false,
      roundComplete: false
    });
  });

  await assertFails(
    setDoc(
      doc(db, "games", "ROOM", "votes", "round01", "teams", "team-a"),
      {
        teamId: "team-a",
        teamName: "Team A",
        choice: "Safe",
        round: 1,
        timestamp: Date.now()
      }
    )
  );
});
