/** Understanding requests for photos and videos in English, Hindi and Hinglish. Plain rules, no model call. */

const VIDEO = /\b(videos?|vids?|clips?|reels?)\b/i;
const NOUN = /\b(pics?|pix|pictures?|photos?|fotos?|photu|images?|imgs?|selfies?|snaps?|nudes?|tasveer\w*|tasvir\w*|videos?|vids?|clips?|reels?)\b|📸|📷|🤳/i;
const EXPLICIT = /\b(nudes?|naked|nangi|topless|boobs?|ass|pussy|lingerie|bra|panty|panties|bikini|without clothes|bina kapd\w*|kapde utaa?r\w*|sexy|hot|bold|xxx)\b/i;
/** Words that turn a mention of a photo into a request for one. */
const WANTS =
  /\b(send|show|share|give|get|want|need|see|any|another|more|please|pls|plz|can i|could i|bhej\w*|dikha\w*|dikhao|dedo|de do|de na|do na|chahiye|chaiye|dekhna|dekhni|dekhu|dekhun|aur|ek)\b|\bdo\s*[!.?]*$|\?\s*$/i;
/** Asking to see them without naming a photo. */
const SEE_YOU = /\b((want|wanna|like) (to )?see you(?! (soon|later|tomorrow|again))|let me see you|show (me )?(yourself|your (body|face|boobs|ass))|(tumhe|tumko|aapko|tujhe) dekhna|khud ko dikha\w*|kuch dikha\w*)\b/i;
/** They are sending one, talking about one, or don't want one. */
const NOT_ASKING =
  /\b(i('ll| will| can|'m| am| have)? ?(just )?(send|sent|sending|share|shared)|bhejta|bhejti|bheju\w*|bhej (raha|rahi|diya|di)|my (pic|photo|picture|image|selfie|video)s?|(meri|mera|mere|apni khud) (pic|photo|video|selfie|tasveer)\w*|don'?t send|do not send|no (more )?(pics?|photos?|videos?)|mat (bhej\w*|dikha\w*)|nahi chahiye)\b/i;
const PRAISE = /^(wow|nice|cute|beautiful|lovely|great|good|hot|sexy|love|loved|i love|mast|achh?i|sundar|kya)\b[^?]*\b(pics?|pictures?|photos?|images?|selfies?|videos?)\b(?!.*\b(send|bhej\w*|more|another|aur|please|pls|chahiye)\b)/i;

export interface MediaRequest {
  video: boolean;
  explicit: boolean;
}

/** What they asked to see, or null if they didn't ask. */
export function readMediaRequest(text: string): MediaRequest | null {
  const t = text.trim().replace(/[’‘]/g, "'");
  if (NOT_ASKING.test(t)) return null;
  const short = t.split(/\s+/).length <= 3;
  const asks = SEE_YOU.test(t) || (NOUN.test(t) && !PRAISE.test(t) && (short || WANTS.test(t)));
  return asks ? { video: VIDEO.test(t), explicit: EXPLICIT.test(t) } : null;
}

/** After a tease, anything short that isn't a no means "go on". */
export function playsAlong(text: string): boolean {
  return text.trim().split(/\s+/).length <= 10 && !/\b(no|nah|nahi|nahin|rehne do|chhodo|chodo|leave it|never ?mind|stop|bye|good ?night)\b/i.test(text);
}

const STOPWORDS = new Set('send show photo photos pic pics picture image images selfie video videos please you your the and for with one more mujhe apni apna tumhari bhejo bhej dikhao dikha chahiye kuch koi hai kya wali wala mein'.split(' '));

export interface Pickable {
  type: 'IMAGE' | 'VIDEO';
  caption: string;
  tags: string[];
}

/** How well a library item fits what they asked for. Tag an item "explicit" so it waits for the right moment. */
export function fitScore(item: Pickable, request: MediaRequest, text: string, intimate: boolean): number {
  const about = `${item.caption} ${item.tags.join(' ')}`.toLowerCase();
  const words = new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu)?.filter((w) => !STOPWORDS.has(w)) ?? []);
  let score = 0;
  for (const w of words) if (about.includes(w)) score += 2;
  if (item.type === (request.video ? 'VIDEO' : 'IMAGE')) score += request.video ? 8 : 4;
  const explicit = item.tags.some((t) => t.toLowerCase() === 'explicit');
  if (request.explicit) score += explicit ? 5 : 0;
  else if (explicit) score += intimate ? 1 : -6;
  return score;
}

/** Older replies from before photos worked: the model would copy them if it read them again. */
export function deniesMedia(reply: string): boolean {
  return NOUN.test(reply) && /\b(can'?t|cannot|can not|unable to|not able to|not (available|possible|supported)|only (chat|text)|nahi (bhej|dikha) (sakti|sakta)|possible nahi|available nahi)\b/i.test(reply.replace(/[’‘]/g, "'"));
}
