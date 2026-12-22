
export const buildTree = (flatList) => {
    const map = {};
    const roots = [];

    flatList.forEach(loc => {
        map[loc.id] = { ...loc, children: [] };
    });

    flatList.forEach(loc => {
        if (loc.parent_id && map[loc.parent_id]) {
            map[loc.parent_id].children.push(map[loc.id]);
        } else {
            roots.push(map[loc.id]);
        }
    });

    return roots;
};
