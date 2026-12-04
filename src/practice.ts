export interface PracticeQuestion {
  id: string;
  category: string;
  title: string;
  difficulty: string;
  minutes: number;
  topic: string;
  prompt: string;
  constraints: string[];
  hints: string[];
  criteria: string[];
  outline: string[];
}

/** The first practice exercise for a topic, if one is published. */
export function practiceForTopic(topicSlug: string, questions: PracticeQuestion[]): PracticeQuestion | undefined {
  return questions.find((q) => q.topic === topicSlug);
}

/** Standard session lengths offered by the practice timer, in minutes. */
export const TIMER_MINUTES = [5, 10, 15, 20, 30];

/** Timer choices for an exercise: the standard lengths plus the exercise's own suggestion, sorted. */
export function timerOptions(suggested: number): number[] {
  const all = new Set(TIMER_MINUTES);
  if (Number.isInteger(suggested) && suggested > 0) all.add(suggested);
  return [...all].sort((a, b) => a - b);
}
