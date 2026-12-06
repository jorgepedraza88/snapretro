import { generateText } from 'ai';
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

    const prompt = `Generate a structured summary in Markdown format for the following information:

* **Retrospective Meeting:** - use h2 font size
    * *Host*: [adminName] - use normal text size
    * *Date*: [date] - use normal text size
    * *Participants*: [participants] - use normal text size
    *
        * [sectionName - use h2]: (only include section name)
        * [use list format - Make a summary of the section - don't use summary word - give importance to the most relevant information and format it to a clear and concise summary]
        * [sectionName - use h2]: (only include section name)
        * [use list format - Make a summary of the section - don't use summary word - give importance to the most relevant information and format it to a clear and concise summary]
        * (repeat with the rest of the sections)

**Markdown format:**

* Use headings (H2, H3, H4) for titles and subtitles.
* Use bold to emphatize the important parts, inside the sections.
* Use bold for Host, Date and Participants tags

**Important**:
* Make sure the summary is clear and concise.
* Avoid including personal information or sensitive data.
* Make sure the summary is well formatted and easy to read.
* Organize and give importance to the most relevant information, taking in account the number of votes but do not include the number of votes in the summary.
* Do not include users ids or personal information in the summary.

SummaryJSON:
${JSON.stringify(formattedBody)}
`;

    const { text } = await generateText({
      model: getAiModel(),
      system: 'casual tone, natural output in a well formatted text',
      prompt,
      temperature: 0.9,
      abortSignal: request.signal
    });

    return NextResponse.json({ summary: text, cached: false });
  } catch (error) {
    logAiError('AI summary', error);
    return NextResponse.json({ error: SUMMARY_ERROR_MESSAGE }, { status: 500 });
  }
}
