function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Hides the answer inside a fill-in-the-blank sentence.
export function blankOut(question: string, answer?: string) {
  const trimmed = answer?.toString().trim();

  return trimmed
    ? question.replace(new RegExp(escapeRegExp(trimmed), "i"), "_____")
    : question;
}

// What a student may see of an exam: the questions, never the answers.
export function withoutAnswers(exam: any) {
  return {
    ...exam,
    items: (exam.items ?? []).map(({ correctAnswer, ...item }: any) => ({
      ...item,
      question:
        item.type === "fill-in-the-blank"
          ? blankOut(item.question, correctAnswer)
          : item.question,
    })),
  };
}
