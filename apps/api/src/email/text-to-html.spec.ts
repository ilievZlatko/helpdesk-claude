import { textToHtml } from './text-to-html.js';

describe('textToHtml', () => {
  it('makes paragraphs and line breaks', () => {
    expect(textToHtml('Hi,\n\nLine one\nLine two')).toBe(
      '<p>Hi,</p>\n<p>Line one<br>Line two</p>',
    );
  });

  it('escapes HTML', () => {
    expect(textToHtml('<script>alert("x")</script> & co')).toBe(
      '<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; co</p>',
    );
    expect(textToHtml("<a href='javascript:x'>")).toBe(
      '<p>&lt;a href=&#39;javascript:x&#39;&gt;</p>',
    );
  });
});
