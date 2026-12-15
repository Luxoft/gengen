import { OptionalKind, MethodDeclarationStructure, ImportDeclarationStructure } from 'ts-morph';

import { AngularServicesGenerator } from '../../../src/generators/angular/AngularServicesGenerator';
import { AngularServicesMethodGenerator } from '../../../src/generators/angular/AngularServicesMethodGenerator';
import { PropertyKind } from '../../../src/models/kinds/PropertyKind';
import { MethodKind } from '../../../src/models/kinds/MethodKind';
import { MethodOperation } from '../../../src/models/kinds/MethodOperation';
import { IMethodModel } from '../../../src/models/method-parameter/IMethodModel';
import { ITypeInfo } from '../../../src/models/method-parameter/ITypeInfo';
import { UriBuilder } from '../../../src/services/UriBuilder';
import { AliasResolver } from '../../../src/services/AliasResolver';

class TestAngularServicesMethodGenerator extends AngularServicesMethodGenerator {
    public testCreatePipe(returnType: ITypeInfo): string {
        return this.createPipe(returnType);
    }

    public testNeedPipe(returnType: ITypeInfo | undefined): boolean {
        return this.needPipe(returnType);
    }

    public testGetMethodCodeStructures(methodModel: IMethodModel): OptionalKind<MethodDeclarationStructure> {
        return this.getMethodCodeStructures(methodModel);
    }
}

class TestAngularServicesGenerator extends AngularServicesGenerator {
    public testGetImports(): ImportDeclarationStructure[] {
        return this.getImports();
    }
}

function typeInfo(kind: PropertyKind, isCollection = false): ITypeInfo {
    const names: Record<PropertyKind, string> = {
        [PropertyKind.None]: 'string',
        [PropertyKind.Date]: 'Date',
        [PropertyKind.Guid]: 'Guid',
        [PropertyKind.Object]: 'ObjectModel',
        [PropertyKind.Enum]: 'EnumModel',
        [PropertyKind.Identity]: 'IdentityModel',
        [PropertyKind.Union]: 'UnionModel'
    };

    return {
        isCollection,
        isModel: kind === PropertyKind.Object,
        type: {
            kind,
            type: names[kind],
            dtoType: kind === PropertyKind.Guid ? 'string' : names[kind],
            isNullable: false
        }
    };
}

describe('AngularServicesMethodGenerator GUID mapping', () => {
    const generator = new TestAngularServicesMethodGenerator(new UriBuilder());

    test('single GUID return preserves mapGuid()', () => {
        expect(generator.testCreatePipe(typeInfo(PropertyKind.Guid))).toBe('mapGuid()');
    });

    test('GUID collection maps each string to a Guid', () => {
        expect(generator.testCreatePipe(typeInfo(PropertyKind.Guid, true))).toBe('map((z: string[]) => z ? z.map(x => new Guid(x)) : [])');
    });

    test('GUID collection mapping safely handles an empty collection', () => {
        const pipe = generator.testCreatePipe(typeInfo(PropertyKind.Guid, true));
        expect(pipe).toContain('z.map(x => new Guid(x))');
        expect(pipe).toContain(': []');
    });

    test('non-GUID collection behavior remains unchanged', () => {
        expect(generator.testCreatePipe(typeInfo(PropertyKind.Object, true))).toBe('$mappers.mapCollection($models.ObjectModel)');
    });

    test('ordinary string return does not receive GUID mapping', () => {
        expect(generator.testNeedPipe(typeInfo(PropertyKind.None))).toBe(false);
    });

    test('generated UUID array method uses string[] DTO and Observable<Guid[]> return', () => {
        const methodModel: IMethodModel = {
            kind: MethodKind.Default,
            operation: MethodOperation.GET,
            name: 'getGuids',
            parameters: [],
            returnType: typeInfo(PropertyKind.Guid, true),
            originUri: '/guids'
        };

        const structure = generator.testGetMethodCodeStructures(methodModel);
        expect(structure.returnType).toBe('Observable<Guid[]>');

        const lines: string[] = [];
        const writer = {
            writeLine: (line: string) => lines.push(line),
            withIndentationLevel: (_level: number, callback: () => void) => callback()
        };

        if (typeof structure.statements === 'function') {
            structure.statements(writer as never);
        }

        expect(lines.join('\n')).toContain('return this.get<string[]>(');
        expect(lines.join('\n')).toContain('`/guids`,');
        expect(lines.join('\n')).toContain('map((z: string[]) => z ? z.map(x => new Guid(x)) : [])');
        expect(lines.join('\n')).not.toContain('mapGuid()');
    });

    test('generated Angular imports include RxJS map and Guid support', () => {
        const aliasResolver = new AliasResolver({
            alias: 'test',
            output: '',
            utilsRelativePath: './libs',
            all: false,
            withRequestOptions: false,
            unstrictId: false
        } as never);
        const servicesGenerator = new TestAngularServicesGenerator(
            aliasResolver,
            generator as never,
            {
                utilsRelativePath: './libs',
                unstrictId: false
            } as never
        );

        const imports = servicesGenerator.testGetImports();
        expect(imports).toContainEqual(
            expect.objectContaining({
                moduleSpecifier: 'rxjs/operators',
                namedImports: [{ name: 'map' }]
            })
        );
    });
});
