import type { QuizSet } from '../lib/quiz';

// DRAFT questions for December's book, written by Claude for review before members see them.
// Ten questions per level. Unlock points are approximate shares of the book; confirm them against the chapters.
// Once the Quizzes tab in the sign-up sheet has Approved rows for this book, those replace these.
export const bundledQuizzes: QuizSet[] = [
  {
    id: 'baba-segi:opening', bookId: 'baba-segi', title: 'Opening chapters', unlockAt: 0.2, status: 'approved',
    questions: [
      { q: 'In which city does the Alao household live?', options: ['Lagos', 'Ibadan', 'Abeokuta', 'Ilorin'], answer: 1, explanation: 'The story is set in Ibadan.' },
      { q: 'What is Baba Segi’s given name?', options: ['Ishola Alao', 'Akin Alao', 'Taju Alao', 'Femi Alao'], answer: 0, explanation: 'He is Ishola Alao; “Baba Segi” means father of Segi.' },
      { q: 'Where does Bolanle stand among Baba Segi’s wives?', options: ['First wife', 'Second wife', 'Third wife', 'Fourth wife'], answer: 3, explanation: 'Bolanle is the newest, fourth wife.' },
      { q: 'What sets Bolanle apart from the other wives?', options: ['She runs a market stall', 'She is a university graduate', 'She is related to Teacher', 'She grew up in the same compound'], answer: 1, explanation: 'Her education makes her an outsider in the household.' },
      { q: 'What troubles Baba Segi about his new wife early on?', options: ['She has not had a child', 'She refuses to cook', 'She spends his money', 'She wants to move to Lagos'], answer: 0, explanation: 'Her childlessness drives much of the early story.' },
      { q: 'Who is the first and most senior wife?', options: ['Iya Tope', 'Iya Femi', 'Iya Segi', 'Bolanle'], answer: 2, explanation: 'Iya Segi, mother of Segi, is the first wife.' },
      { q: 'How do the senior wives receive Bolanle at first?', options: ['With open warmth', 'With suspicion and hostility', 'With indifference', 'As a long-lost relative'], answer: 1, explanation: 'They see the educated newcomer as a threat to their place.' },
      { q: 'How is the story told?', options: ['Only by Baba Segi', 'Only by Bolanle', 'Through several characters’ voices', 'As a series of letters'], answer: 2, explanation: 'The wives and others take turns telling their side.' },
      { q: 'What do the wives’ names, like “Iya Segi”, mean?', options: ['Their home towns', 'Mother of their first child', 'Their family trades', 'Their ages'], answer: 1, explanation: '“Iya” means mother: Iya Segi is Segi’s mother.' },
      { q: 'What kind of household is Baba Segi’s?', options: ['Monogamous', 'Polygamous', 'A boarding house', 'A shared family business'], answer: 1, explanation: 'He has four wives under one roof.' },
    ],
  },
  {
    id: 'baba-segi:middle', bookId: 'baba-segi', title: 'Middle chapters', unlockAt: 0.55, status: 'approved',
    questions: [
      { q: 'Who is Segi?', options: ['Iya Femi’s niece', 'Iya Segi’s daughter and Baba Segi’s first child', 'Bolanle’s younger sister', 'Teacher’s daughter'], answer: 1, explanation: 'Baba Segi takes his name from his first child, Segi.' },
      { q: 'Whose advice does Baba Segi seek about his troubles at home?', options: ['Teacher', 'His driver', 'His mother', 'The village chief'], answer: 0, explanation: 'Teacher is his friend and adviser.' },
      { q: 'Why does Baba Segi take Bolanle to hospital?', options: ['She has malaria', 'To find out why she has not conceived', 'For a broken arm', 'To visit a relative'], answer: 1, explanation: 'The hospital visits begin the chain of events that exposes the household’s secrets.' },
      { q: 'Which two wives work together against Bolanle?', options: ['Iya Tope and Iya Femi', 'Iya Segi and Iya Tope', 'Iya Segi and Iya Femi', 'None of them'], answer: 2, explanation: 'Iya Segi and Iya Femi see Bolanle as a threat.' },
      { q: 'Which wife is often seen as the quietest and gentlest?', options: ['Iya Segi', 'Iya Tope', 'Iya Femi', 'Bolanle'], answer: 1, explanation: 'Iya Tope is the softer, quieter presence among the senior wives.' },
      { q: 'How did Iya Tope come to marry Baba Segi?', options: ['They met at university', 'Her father gave her to him after a poor harvest', 'She answered a newspaper advert', 'Teacher arranged it as a favour'], answer: 1, explanation: 'Her father, a struggling farmer, gave her in marriage to settle matters with Baba Segi.' },
      { q: 'What does Iya Femi’s backstory reveal?', options: ['A privileged childhood abroad', 'An orphaned girl who was badly mistreated before marriage', 'A career as a teacher', 'A secret first marriage to Teacher'], answer: 1, explanation: 'Her hardship explains her hunger for security and her ruthlessness.' },
      { q: 'What does Iya Segi value above almost everything?', options: ['Education', 'Money and security', 'Religion', 'Travel'], answer: 1, explanation: 'Iya Segi is driven by wealth and control.' },
      { q: 'Why is the hospital a dangerous place for the senior wives?', options: ['It is far away', 'Tests could expose what they have hidden', 'They owe the doctor money', 'It is run by Bolanle’s family'], answer: 1, explanation: 'Medical answers threaten the household’s secrets.' },
      { q: 'What does Bolanle gradually realise about the household?', options: ['It is in debt', 'The wives are hiding something about the children', 'Baba Segi plans to move', 'Teacher owns the house'], answer: 1, explanation: 'Her questions start to pull at the household’s biggest secret.' },
    ],
  },
  {
    id: 'baba-segi:final', bookId: 'baba-segi', title: 'Final chapters', unlockAt: 0.9, status: 'approved',
    questions: [
      { q: 'What happens to Segi?', options: ['She marries and leaves', 'She eats food poisoned for Bolanle and dies', 'She moves abroad', 'She runs away with Bolanle'], answer: 1, explanation: 'The plot against Bolanle claims Segi instead.' },
      { q: 'What do the medical tests reveal?', options: ['Bolanle cannot have children', 'Baba Segi cannot father children', 'Iya Tope is ill', 'Nothing unusual'], answer: 1, explanation: 'The result upends everything the household has pretended.' },
      { q: 'What does this mean for the children of the house?', options: ['They are all adopted', 'Baba Segi is not their biological father', 'They are Teacher’s nieces and nephews', 'Nothing changes for them'], answer: 1, explanation: 'The other wives had their children by other men.' },
      { q: 'Who carries the blame for Segi’s death?', options: ['Bolanle', 'Teacher', 'The wives who planned the poisoning', 'The doctor'], answer: 2, explanation: 'The poison was meant for Bolanle; the plotters’ scheme killed Segi.' },
      { q: 'How does Baba Segi respond once the truth is out?', options: ['He throws all the wives out', 'He keeps the household together and claims the children as his', 'He leaves Ibadan', 'He marries a fifth wife'], answer: 1, explanation: 'Pride and love for the children lead him to keep up appearances.' },
      { q: 'What does Bolanle do at the end?', options: ['She becomes the head wife', 'She leaves the household', 'She has twins', 'She marries Teacher'], answer: 1, explanation: 'She leaves to start again.' },
      { q: 'Why is Bolanle the one who can leave?', options: ['She has children to take', 'Her education gives her other options', 'Baba Segi banishes her', 'Teacher pays her fare'], answer: 1, explanation: 'Unlike the others, she has a path outside the marriage.' },
      { q: 'What do the “secret lives” of the title mainly refer to?', options: ['Baba Segi’s business deals', 'The wives’ hidden pasts and what they have concealed', 'A secret society in Ibadan', 'Letters hidden in the house'], answer: 1, explanation: 'Each wife carries a past, and a secret, that shapes the household.' },
      { q: 'Which theme runs through the whole novel?', options: ['Space travel', 'Power, pride and survival inside a polygamous marriage', 'Political elections', 'Life at sea'], answer: 1, explanation: 'The novel examines what women do to survive within a patriarchal household.' },
      { q: 'What is the overall tone of the novel?', options: ['Purely tragic', 'Comic and satirical, with dark turns', 'Dry and technical', 'Fantastical'], answer: 1, explanation: 'Humour sits alongside cruelty and loss.' },
    ],
  },
];
