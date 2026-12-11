
const serializeData = (data) => {
    if (data === undefined || data === null) {
        return data;
    }

    return JSON.parse(
        JSON.stringify(data, (key, value) =>
            typeof value === "bigint"
                ? value.toString()
                : value
        )
    );
};

module.exports = {
    serializeData
};
