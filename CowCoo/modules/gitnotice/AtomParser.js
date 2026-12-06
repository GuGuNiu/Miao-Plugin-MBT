export function Extract_Image_Urls(rawHtml = "") {
  const images = [];
  const decoded = String(rawHtml || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
  const imgTagRegex = /<img[^>]+src=["'](https?:\/\/[^"']+)["'][^>]*>/gi;
  let match;
  while ((match = imgTagRegex.exec(decoded)) !== null) {
    if (match[1] && !images.includes(match[1])) {
      images.push(match[1]);
    }
  }

  const mdImgRegex = /!\[.*?\]\((https?:\/\/[^\s\)]+)\)/gi;
  while ((match = mdImgRegex.exec(decoded)) !== null) {
    if (match[1] && !images.includes(match[1])) {
      images.push(match[1]);
    }
  }

  return images;
}

export function Strip_Html_Tags(rawHtml = "") {
  return String(rawHtml || "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

export function Decode_Xml_Entities(text = "") {
  return String(text || "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&");
}

function Extract_Tag_Content(xmlText, tagName) {
  const reg = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i");
  const match = xmlText.match(reg);
  return match ? match[1].trim() : "";
}

export function Parse_Atom_Entries(atomXml = "") {
  const entries = [];
  const entryRegex = /(?:<entry>|<item>)([\s\S]*?)(?:<\/entry>|<\/item>)/gi;
  let match;

  while ((match = entryRegex.exec(atomXml)) !== null) {
    const entryBlock = match[1];
    const id = Extract_Tag_Content(entryBlock, "id") || Extract_Tag_Content(entryBlock, "guid");
    const title = Extract_Tag_Content(entryBlock, "title");
    const updated = Extract_Tag_Content(entryBlock, "updated") || Extract_Tag_Content(entryBlock, "pubDate");
    const rawContent =
      Extract_Tag_Content(entryBlock, "content") ||
      Extract_Tag_Content(entryBlock, "content:encoded") ||
      Extract_Tag_Content(entryBlock, "description");
    const content = Decode_Xml_Entities(rawContent);

    let link = "";
    const linkMatch = entryBlock.match(/<link[^>]+href=["']([^"']+)["']/i);
    if (linkMatch) {
      link = linkMatch[1];
    } else {
      const linkTag = Extract_Tag_Content(entryBlock, "link");
      if (linkTag) link = linkTag;
    }

    let authorName = "";
    const authorBlock = Extract_Tag_Content(entryBlock, "author");
    if (authorBlock) {
      authorName = Extract_Tag_Content(authorBlock, "name") || Strip_Html_Tags(authorBlock);
    }
    if (!authorName) {
      authorName = Extract_Tag_Content(entryBlock, "dc:creator");
    }

    let avatarUrl = "";
    const mediaMatch = entryBlock.match(/<(?:media:thumbnail|thumbnail)[^>]+url=["']([^"']+)["']/i);
    if (mediaMatch) {
      avatarUrl = mediaMatch[1];
    }

    let sha = "";
    const shaMatch = `${id} ${link}`.match(/(?:Commit\/|\/commit\/|\/commits\/|sha=)([0-9a-fA-F]{7,40})/i);
    if (shaMatch) {
      sha = shaMatch[1];
    }

    const images = Extract_Image_Urls(content);
    const plainContent = Strip_Html_Tags(content);
    const parsedTime = updated ? new Date(updated).getTime() : 0;
    const updatedAt = Number.isFinite(parsedTime) && parsedTime > 0 ? parsedTime : 0;

    entries.push({
      id,
      sha: sha ? sha.slice(0, 15) : "",
      fullSha: sha || "",
      title: Strip_Html_Tags(title),
      updatedAt,
      author: authorName,
      avatarUrl,
      link,
      content: plainContent,
      rawContent: content,
      images
    });
  }

  return entries;
}

export default {
  Extract_Image_Urls,
  Strip_Html_Tags,
  Decode_Xml_Entities,
  Parse_Atom_Entries
};
