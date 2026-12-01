const Capsule_Line_Spec = {
    Base_Width: 54,
    CJK_Width: 13,
    ASCII_Width: 7,
    Gap_Width: 6,
    Container_Width: 349
};

export function Capsule() {
    const measure = (part) => {
        let textWidth = 0;
        for (const char of String(part.name || "")) textWidth += /[^\u0000-\u00ff]/.test(char) ? Capsule_Line_Spec.CJK_Width : Capsule_Line_Spec.ASCII_Width;
        return Capsule_Line_Spec.Base_Width + textWidth;
    };
    const fold = (parts) => {
        const [widest, ...rest] = parts;
        const left = [];
        const right = [];
        rest.forEach((part, index) => (index % 2 === 0 ? left.unshift(part) : right.push(part)));
        return [...left, widest, ...right];
    };
    const group = (parts) => {
        if (!Array.isArray(parts) || parts.length === 0) return [];
        const { Gap_Width, Container_Width } = Capsule_Line_Spec;
        const sorted = parts
            .map((part, index) => ({ part, index, width: measure(part) }))
            .sort((a, b) => b.width - a.width || a.index - b.index);
        const rows = [];
        let current = [];
        let currentWidth = 0;
        for (const item of sorted) {
            const nextWidth = current.length === 0 ? item.width : currentWidth + Gap_Width + item.width;
            if (current.length > 0 && nextWidth > Container_Width) {
                rows.push(current);
                current = [item];
                currentWidth = item.width;
            } else {
                current.push(item);
                currentWidth = nextWidth;
            }
        }
        rows.push(current);
        if (rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 2].length > 2) {
            rows[rows.length - 1].unshift(rows[rows.length - 2].pop());
        }
        return rows.map((row) => fold(row.map((item) => item.part)));
    };
    return { group };
}

export default { Capsule };
