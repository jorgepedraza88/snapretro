import { streamText } from 'ai';
import { NextResponse } from 'next/server';

import { getAiModel, logAiError } from '../ai';
import { formatSummaryInput, SUMMARY_ERROR_MESSAGE, type SummaryRequest } from '../summary';

export async function POST(request: Request) {
  try {
    const symmetricKey = request.headers.get('x-encrypted-key');

    if (!symmetricKey) {
      return NextResponse.json({ error: 'Missing encryption key' }, { status: 400 });
    }

    const body = (await request.json()) as SummaryRequest;
    const formattedBody = formatSummaryInput(body, symmetricKey);

    const systemPrompt = `You are a retrospective meeting summarizer. Your task is to generate clear, concise summaries in Markdown format with a casual, natural tone.

**Output Structure:**

The summary must follow this exact structure:
1. **Retrospective Meeting:** (H2 heading)
   - **Host**: [adminName]
   - **Date**: [date]
   - **Participants**: [comma-separated list of participants]

2. For each section in the data:
   - **[Section Name]** (H2 heading)
   - Bullet list summarizing the section content
   - Emphasize the most important points with **bold**
   - Organize information by relevance

**Formatting Rules:**

* Use H2 headings (##) for "Retrospective Meeting" and each section name
* Use bold (**text**) for emphasis on important information
* Use bold for labels: Host, Date, and Participants
* Keep the tone casual and natural
* Make the summary clear, concise, and easy to read

**Content Guidelines:**

* Prioritize the most relevant information based on the number of votes
* DO NOT mention vote counts in the summary
* DO NOT include user IDs or any personal identifiable information
* DO NOT include sensitive data
* DO NOT use the word "summary" in the content
* Focus on the actual content and insights, not metadata`;

    const result = streamText({
      model: getAiModel(),
      system: systemPrompt,
      prompt: `Generate a structured summary for the following retrospective meeting data:\n\n${JSON.stringify(formattedBody, null, 2)}`,
      temperature: 0.7,
      abortSignal: request.signal,
      onError: ({ error }) => logAiError('AI summary', error)
    });

    return result.toUIMessageStreamResponse({
      sendReasoning: false,
      onError: () => SUMMARY_ERROR_MESSAGE
    });
  } catch (error) {
    logAiError('AI summary', error);
    return NextResponse.json({ error: SUMMARY_ERROR_MESSAGE }, { status: 500 });
  }
}
