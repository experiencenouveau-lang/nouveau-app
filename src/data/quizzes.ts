import type { QuizSet } from '../lib/quiz';

// DRAFT questions for December's book, written by Claude for review before members see them.
// Unlock points are approximate shares of the book; confirm them against the chapters.
// Once the Quizzes tab in the sign-up sheet is live, quizzes there replace these.
export const bundledQuizzes: QuizSet[] = [
  {
    id: 'baba-segi:opening', bookId: 'baba-segi', title: 'Opening chapters', unlockAt: 0.2, status: 'draft',
    questions: [
      { q: 'In which city does the Alao household live?', options: ['Lagos', 'Ibadan', 'Abeokuta', 'Ilorin'], answer: 1, explanation: 'The story is set in Ibadan.' },
      { q: 'Where does Bolanle stand among Baba Segi’s wives?', options: ['First wife', 'Second wife', 'Third wife', 'Fourth wife'], answer: 3, explanation: 'Bolanle is the newest, fourth wife.' },
      { q: 'What sets Bolanle apart from the other wives?', options: ['She runs a market stall', 'She is a university graduate', 'She is related to Teacher', 'She grew up in the same compound'], answer: 1, explanation: 'Her education makes her an outsider in the household.' },
      { q: 'What troubles Baba Segi about his new wife early on?', options: ['She has not had a child', 'She refuses to cook', 'She spends his money', 'She wants to move to Lagos'], answer: 0, explanation: 'Her childlessness drives much of the early story.' },
    ],
  },
  {
    id: 'baba-segi:middle', bookId: 'baba-segi', title: 'Middle chapters', unlockAt: 0.55, status: 'draft',
    questions: [
      { q: 'Who is Segi?', options: ['Iya Femi’s niece', 'Iya Segi’s daughter and Baba Segi’s first child', 'Bolanle’s younger sister', 'Teacher’s daughter'], answer: 1, explanation: 'Baba Segi takes his name from his first child, Segi.' },
      { q: 'Whose advice does Baba Segi seek about his troubles at home?', options: ['Teacher', 'His driver', 'His mother', 'The village chief'], answer: 0, explanation: 'Teacher is his friend and adviser.' },
      { q: 'Why does Baba Segi take Bolanle to hospital?', options: ['She has malaria', 'To find out why she has not conceived', 'For a broken arm', 'To visit a relative'], answer: 1, explanation: 'The hospital visits begin the chain of events that exposes the household’s secrets.' },
      { q: 'Which two wives work together against Bolanle?', options: ['Iya Tope and Iya Femi', 'Iya Segi and Iya Tope', 'Iya Segi and Iya Femi', 'None of them'], answer: 2, explanation: 'Iya Segi and Iya Femi see Bolanle as a threat.' },
    ],
  },
  {
    id: 'baba-segi:final', bookId: 'baba-segi', title: 'Final chapters', unlockAt: 0.9, status: 'draft',
    questions: [
      { q: 'What happens to Segi?', options: ['She marries and leaves', 'She eats food poisoned for Bolanle and dies', 'She moves abroad', 'She runs away with Bolanle'], answer: 1, explanation: 'The plot against Bolanle claims Segi instead.' },
      { q: 'What do the medical tests reveal?', options: ['Bolanle cannot have children', 'Baba Segi cannot father children', 'Iya Tope is ill', 'Nothing unusual'], answer: 1, explanation: 'The result upends everything the household has pretended.' },
      { q: 'What does Bolanle do at the end?', options: ['She becomes the head wife', 'She leaves the household', 'She has twins', 'She marries Teacher'], answer: 1, explanation: 'She leaves to start again.' },
      { q: 'What do the “secret lives” of the title mainly refer to?', options: ['Baba Segi’s business deals', 'The wives’ hidden pasts and what they have concealed', 'A secret society in Ibadan', 'Letters hidden in the house'], answer: 1, explanation: 'Each wife carries a past, and a secret, that shapes the household.' },
    ],
  },
];
