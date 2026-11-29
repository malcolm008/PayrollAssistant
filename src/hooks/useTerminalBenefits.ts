import { useEffect, useState } from "react";

export interface TerminalBenefit {
    id: string;
    name: string;
    description: string;
    active: boolean;
}

export type TerminalBenefitInput = Omit<TerminalBenefit, "id">;

const STORAGE_KEY = "payroll_terminal_benefits";

function load(): TerminalBenefit[] {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? JSON.parse(saved) : [];

        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function useTerminalBenefits() {
    const [benefits, setBenefits] = useState<TerminalBenefit[]>(load);

    useEffect(() => {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(benefits));
    }, [benefits]);

    const clean = (input: TerminalBenefitInput, ignoreId?: string) : TerminalBenefitInput => {
        const name = input.name.trim();

        if (!name) throw new Error("Enter a name.");

        const duplicate = benefits.some(
            (benefit) => benefit.id !== ignoreId && benefit.name.toLowerCase() === name.toLowerCase(),
        );

        if (duplicate) throw new Error(`"${name}" already exists.`);

        return {
            name, 
            description: input.description.trim(),
            active: input.active,
        };
    };

    const addBenefit = (input: TerminalBenefitInput) => {
        const cleaned = clean(input);

        setBenefits((current) => [
            ...current,
            { id: crypto.randomUUID(), ...cleaned },
        ]);
    };

    const updateBenefit = (id: string, input: TerminalBenefitInput) => {
        const cleaned = clean(input, id);

        setBenefits((current) => current.map((benefit) => benefit.id === id ? { ...benefit, ...cleaned } : benefit ));
    };

    const deleteBenefit =  (id: string) => {
        setBenefits((current) => current.filter((benefit) => benefit.id !== id));
    };

    const toggleBenefitStatus = (id: string) => {
        setBenefits((current) => current.map((benefit) => benefit.id === id ? { ...benefit, active: !benefit.active } : benefit));
    };

    return {
        benefits,
        addBenefit,
        updateBenefit,
        deleteBenefit,
        toggleBenefitStatus,
    };
}