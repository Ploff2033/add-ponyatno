// Ticket 1 from the downloaded ABM mirror. Official-source verification is still pending.
const TICKET = {
  "id": "abm-01-v2026-q3",
  "status": "mirror",
  "sourceUrl": "https://github.com/etspring/pdd_russia/releases/tag/V2026.Q3.0",
  "officialSourceUrl": "https://госавтоинспекция.рф/mens/avtovladeltsam/abm",
  "revision": "V2026.Q3.0",
  "number": 1,
  "category": "ABM"
};
const QUESTIONS = [
  {"id":"abm-01-01","sourceId":"ffd0c95b28a89bd4faff45a8874c4fb3","answerIds":["a","b","c"],"correct":1},
  {"id":"abm-01-02","sourceId":"050bbd8d2ba901e0b895141adadf7a60","answerIds":["a","b","c"],"correct":0,"image":"assets/tickets/abm-01/a892d06d8894c889e7bdaa33817173f0.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-03","sourceId":"7d6121c8ec64a113baa6047a457e9c10","answerIds":["a","b","c"],"correct":0,"image":"assets/tickets/abm-01/8b73d8b6c47ddccfbdc5f54a88a77c44.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-04","sourceId":"d2e3295129c877898159a3c4e9050771","answerIds":["a","b","c","d"],"correct":3,"image":"assets/tickets/abm-01/62c4ac05b09889fa4d4e3dc865f0e72d.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-05","sourceId":"7c97d4c309cb475c0f1309aba4c40e71","answerIds":["a","b","c","d"],"correct":1,"image":"assets/tickets/abm-01/d08d946f8c929186eccd681ea3fcd0fc.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-06","sourceId":"627f7626e7460498d50c0570c86d82f4","answerIds":["a","b","c"],"correct":1},
  {"id":"abm-01-07","sourceId":"ca976eeda460719cc594c0a40bb82616","answerIds":["a","b","c","d"],"correct":3},
  {"id":"abm-01-08","sourceId":"14452bb58352a0cd0f19b3f3c48f2459","answerIds":["a","b","c"],"correct":2,"image":"assets/tickets/abm-01/f97b0d0d3b33bb47d1c53683dd85d132.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-09","sourceId":"461cfbf602ac658c04d0db29322e9b2e","answerIds":["a","b","c"],"correct":0,"image":"assets/tickets/abm-01/068126d9ddef957ad34c7ab1402a67c7.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-10","sourceId":"13240b68ca2e4475deb368dc5781c48f","answerIds":["a","b","c"],"correct":2,"image":"assets/tickets/abm-01/774a6c4c92c6d073244d9f3b403513d8.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-11","sourceId":"b66d8c08aba6ec232a4c6669efbbe61a","answerIds":["a","b","c"],"correct":0,"image":"assets/tickets/abm-01/349669400b7d096565380fbcc84d474b.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-12","sourceId":"297e2e1b88020c6dc2849cd6b990d08a","answerIds":["a","b","c"],"correct":2,"image":"assets/tickets/abm-01/d3f0ebe98ece16bb665af49c1e2ca32c.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-13","sourceId":"d0063ffc0bad8476f04187c35b74b917","answerIds":["a","b","c","d"],"correct":2,"image":"assets/tickets/abm-01/3b67a9b0a5f5f19c27fdd4c6fe1fa361.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-14","sourceId":"09c728e5fcea9efdbd7c74d6f656b64d","answerIds":["a","b","c","d"],"correct":0,"image":"assets/tickets/abm-01/d1ca417f0c06955a48e43219de1ca50d.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-15","sourceId":"c64eefab25596af3056aa4b69e92516e","answerIds":["a","b","c"],"correct":2,"image":"assets/tickets/abm-01/b7851e3c6f96315434aee3ebcf212d4e.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-16","sourceId":"764a2188d8c6e13d0b510eca4f241cbf","answerIds":["a","b","c","d"],"correct":3,"image":"assets/tickets/abm-01/d06f76e3b0f3e2a6e45162414fb1c557.webp","imageWidth":604,"imageHeight":225},
  {"id":"abm-01-17","sourceId":"ededa6779bdb9da60ca372a5eacb5335","answerIds":["a","b","c"],"correct":2},
  {"id":"abm-01-18","sourceId":"33877cc9e22d663a0dbe6c210bbe2c14","answerIds":["a","b","c","d"],"correct":3},
  {"id":"abm-01-19","sourceId":"e9f447c2c017515177c3654a447cc12f","answerIds":["a","b","c"],"correct":2},
  {"id":"abm-01-20","sourceId":"2ca7a8b0ecb5bf4207bcf6e9d307d3c6","answerIds":["a","b","c"],"correct":1}
];

function getQuestionText(question, locale) {
  const content = I18n.question(locale, question.id);
  return { question: content.question, answers: question.answerIds.map(id => content.answers[id]), explanation: content.explanation };
}
